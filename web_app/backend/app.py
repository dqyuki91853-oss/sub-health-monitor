"""
亚健康监测与预警系统 — Flask 后端 API
- Apple Watch XML 流式解析
- LLM 食物/情绪提取代理
"""
from flask import Flask, request, jsonify, send_from_directory
from flask_cors import CORS
import xml.etree.ElementTree as ET
import os

app = Flask(__name__, static_folder='../frontend/dist', static_url_path='')
CORS(app)

# 尝试导入评分引擎
try:
    from scoring_engine import full_analysis
    HAS_SCORING = True
except ImportError:
    HAS_SCORING = False

# ============================================================
# XML 解析 API
# ============================================================
@app.route('/api/parse-xml', methods=['POST'])
def parse_xml():
    """解析 Apple Health Export XML 文件，返回结构化 JSON"""
    if 'file' not in request.files:
        return jsonify({'success': False, 'error': '未上传文件'}), 400

    file = request.files['file']
    if file.filename == '':
        return jsonify({'success': False, 'error': '文件名为空'}), 400

    # 保存临时文件
    tmp_path = '/tmp/health_export.xml'
    file.save(tmp_path)

    try:
        records, meta = _parse_xml_streaming(tmp_path)
        # 清理
        os.remove(tmp_path)

        # 统计指标类型
        from collections import Counter
        type_counts = Counter(r['type'] for r in records[:100000])  # 采样前10万条

        return jsonify({
            'success': True,
            'meta': meta,
            'record_count': len(records),
            'type_counts': dict(type_counts.most_common(30)),
            'records': records[:50000],  # 最多返回前5万条
            'truncated': len(records) > 50000,
        })
    except Exception as e:
        if os.path.exists(tmp_path):
            os.remove(tmp_path)
        return jsonify({'success': False, 'error': str(e)}), 500

def _parse_xml_streaming(xml_path, max_records=100000):
    """流式解析 HealthKit XML"""
    records = []
    meta = {}
    count = 0

    context = ET.iterparse(xml_path, events=('end',))
    for event, elem in context:
        if event == 'end':
            tag = elem.tag.split('}')[-1] if '}' in elem.tag else elem.tag

            if tag == 'ExportDate':
                meta['exportDate'] = elem.get('value', '')
            elif tag == 'Me':
                meta['dob'] = elem.get('HKCharacteristicTypeIdentifierDateOfBirth', '')
                meta['sex'] = elem.get('HKCharacteristicTypeIdentifierBiologicalSex', '')
                meta['bloodType'] = elem.get('HKCharacteristicTypeIdentifierBloodType', '')
                meta['cardioMeds'] = elem.get('HKCharacteristicTypeIdentifierCardioFitnessMedicationsUse', '')
            elif tag == 'Record':
                rec = {
                    'type': elem.get('type', ''),
                    'value': elem.get('value', ''),
                    'unit': elem.get('unit', ''),
                    'startDate': elem.get('startDate', ''),
                    'endDate': elem.get('endDate', ''),
                    'sourceName': elem.get('sourceName', ''),
                }
                records.append(rec)
                count += 1
                elem.clear()
                if count >= max_records:
                    break

    return records, meta

# ============================================================
# 评分 API
# ============================================================
@app.route('/api/analyze', methods=['POST'])
def analyze():
    """接收表单数据，返回完整 9 方向分析结果"""
    if not HAS_SCORING:
        return jsonify({'success': False, 'error': '评分引擎未加载'}), 500
    try:
        form_data = request.get_json() or {}
        result = full_analysis(form_data)
        return jsonify({'success': True, 'data': result})
    except Exception as e:
        return jsonify({'success': False, 'error': str(e)}), 400

# ============================================================
# 智能追问检测 API
# ============================================================
@app.route('/api/followup/detect', methods=['POST'])
def followup_detect():
    """检测饮食文本中的模糊项，返回追问问题列表"""
    data = request.get_json() or {}
    text = data.get('text', '')
    if not text.strip():
        return jsonify({'success': False, 'error': '文本为空'}), 400

    try:
        gaps = _detect_gaps(text)
        questions = _generate_followup_questions(gaps)
        return jsonify({
            'success': True,
            'gaps': gaps,
            'questions': questions,
            'total_questions': len(questions),
        })
    except Exception as e:
        return jsonify({'success': False, 'error': str(e)}), 500


@app.route('/api/followup/merge', methods=['POST'])
def followup_merge():
    """合并用户追问回复到原始食物记录"""
    data = request.get_json() or {}
    original_text = data.get('original_text', '')
    answers = data.get('answers', {})  # { question_id: selected_value }
    if not original_text or not answers:
        return jsonify({'success': False, 'error': '参数不足'}), 400

    try:
        merged = _merge_answers(original_text, answers)
        return jsonify({'success': True, 'merged': merged})
    except Exception as e:
        return jsonify({'success': False, 'error': str(e)}), 500


# ============================================================
# 智能追问引擎（规则版）
# ============================================================

# 分量模糊触发词
PORTION_VAGUE_PATTERNS = [
    (['一份', '一碗', '一盘', '一碟', '一点', '一些', '若干', '适量'], 'portion'),
    (['差不多', '大概', '左右', '好像'], 'portion'),
    (['外面吃的', '外卖', '食堂', '聚餐', '出去吃'], 'scene'),
    (['火锅', '烤肉', '自助', 'AA', '大家一起'], 'scene'),
    (['吃了点', '随便吃了', '啃了', '垫了垫'], 'portion'),
    (['喝了一杯', '喝了点', '几口'], 'portion'),
]

# 复合菜品检测
COMPOSITE_DISH_PATTERNS = {
    '面类': (['面', '米线', '米粉', '酸辣粉', '螺蛳粉', '拉面', '拌面', '汤面'],
             ['面条', '浇头肉类', '蔬菜', '汤底', '油']),
    '盖饭/烩饭': (['盖饭', '烩饭', '炒饭', '拌饭', '焗饭', '煲仔饭', '饭'],
                   ['米饭', '浇头/配料', '酱汁', '油']),
    '包子/饺子': (['包子', '饺子', '馄饨', '抄手', '烧卖', '小笼包', '生煎'],
                   ['面皮', '馅料']),
    '火锅': (['火锅', '涮肉', '麻辣烫', '串串', '关东煮'],
             ['锅底', '涮品', '蘸料']),
    '三明治/汉堡': (['三明治', '汉堡', '热狗', '肉夹馍', '卷饼'],
                    ['面包/饼皮', '肉类', '蔬菜', '酱料']),
    '奶茶/饮品': (['奶茶', '咖啡', '果汁', '奶昔', '果茶'],
                  ['杯型', '甜度', '加料']),
}

# 包子馅料追问
BAOZI_FILLINGS = [
    {'label': '猪肉大葱', 'value': 'pork_scallion', 'estimatedGrams': 35},
    {'label': '猪肉白菜', 'value': 'pork_cabbage', 'estimatedGrams': 35},
    {'label': '牛肉', 'value': 'beef', 'estimatedGrams': 40},
    {'label': '三鲜（虾仁/鸡蛋/木耳）', 'value': 'three_fresh', 'estimatedGrams': 30},
    {'label': '素馅（韭菜鸡蛋）', 'value': 'veggie_egg', 'estimatedGrams': 25},
    {'label': '豆沙/糖包', 'value': 'sweet_bean', 'estimatedGrams': 30},
]

# 分量参考选项
PORTION_OPTIONS = {
    'default': [
        {'label': '小份（约半个拳头）', 'value': 'small', 'estimatedGrams': 80, 'icon': '🤏'},
        {'label': '中份（约一个拳头）', 'value': 'medium', 'estimatedGrams': 150, 'icon': '✊'},
        {'label': '大份（约一个半拳头）', 'value': 'large', 'estimatedGrams': 250, 'icon': '🖐️'},
        {'label': '超大', 'value': 'xlarge', 'estimatedGrams': 350, 'icon': '🙌'},
    ],
    'rice': [
        {'label': '小碗（约100g）', 'value': 'small', 'estimatedGrams': 100, 'icon': '🍚'},
        {'label': '中碗（约200g）', 'value': 'medium', 'estimatedGrams': 200, 'icon': '🍚'},
        {'label': '大碗（约300g）', 'value': 'large', 'estimatedGrams': 300, 'icon': '🍚'},
    ],
    'meat': [
        {'label': '少（约50g，半副扑克牌）', 'value': 'small', 'estimatedGrams': 50, 'icon': '🃏'},
        {'label': '正常（约100g，一副扑克牌）', 'value': 'medium', 'estimatedGrams': 100, 'icon': '🃏'},
        {'label': '多（约180g，近两副扑克牌）', 'value': 'large', 'estimatedGrams': 180, 'icon': '🃏'},
    ],
    'drink': [
        {'label': '小杯（约250ml）', 'value': 'small', 'estimatedGrams': 250, 'icon': '🥤'},
        {'label': '中杯（约400ml）', 'value': 'medium', 'estimatedGrams': 400, 'icon': '🥤'},
        {'label': '大杯（约600ml）', 'value': 'large', 'estimatedGrams': 600, 'icon': '🥤'},
    ],
    'baozi_size': [
        {'label': '小笼包大小', 'value': 'small', 'estimatedGrams': 20, 'icon': '🫓'},
        {'label': '中等（手掌心大）', 'value': 'medium', 'estimatedGrams': 50, 'icon': '🫓'},
        {'label': '拳头大', 'value': 'large', 'estimatedGrams': 100, 'icon': '🫓'},
    ],
    'satiation': [
        {'label': '五六分饱', 'value': 'half'},
        {'label': '七八分饱', 'value': 'moderate'},
        {'label': '十分饱', 'value': 'full'},
        {'label': '吃撑了', 'value': 'stuffed'},
    ],
    'soup_drank': [
        {'label': '全喝了', 'value': 'all'},
        {'label': '喝了一半', 'value': 'half'},
        {'label': '喝了几口', 'value': 'sip'},
        {'label': '没喝', 'value': 'none'},
    ],
}


def _detect_gaps(text):
    """检测饮食文本中的信息缺口"""
    gaps = []
    # 提取食物条目（按逗号、句号、顿号、换行分句）
    import re
    sentences = re.split(r'[，。,、\n；;]', text)
    sentences = [s.strip() for s in sentences if s.strip()]

    food_index = 0
    for sent in sentences:
        # 检查是否有食物关键词
        has_food = False
        for dish_type, (keywords, sub_items) in COMPOSITE_DISH_PATTERNS.items():
            for kw in keywords:
                if kw in sent:
                    has_food = True
                    gap = {
                        'foodName': sent,
                        'foodIndex': food_index,
                        'portionConfidence': 0.3,
                        'isComposite': True,
                        'subItems': sub_items,
                        'missingDetails': [],
                        'followupPriority': 8,
                    }

                    # 检查分量是否明确
                    if any(w in sent for w in ['200g', '300g', '100g', '500g', '250g', '150g', '两碗', '三碗', '两个', '三个']):
                        gap['portionConfidence'] = 0.75
                    elif any(w in sent for w in ['一碗', '一份', '一碟', '一盘', '一杯']):
                        gap['portionConfidence'] = 0.45
                    elif any(w in sent for w in ['差不多', '大概', '左右']):
                        gap['portionConfidence'] = 0.35

                    # 包子类追问馅料
                    if any(kw in sent for kw in ['包子', '饺子', '馄饨', '馅饼']):
                        gap['missingDetails'].append({'field': '馅料种类', 'impact': 'high'})
                        gap['missingDetails'].append({'field': '大小', 'impact': 'medium'})

                    # 奶茶类追问杯型甜度
                    if any(kw in sent for kw in ['奶茶', '咖啡', '果汁', '奶昔']):
                        gap['missingDetails'].append({'field': '杯型大小', 'impact': 'medium'})
                        gap['missingDetails'].append({'field': '甜度', 'impact': 'medium'})

                    # 火锅特殊处理
                    if dish_type == '火锅':
                        gap['missingDetails'].append({'field': '锅底类型', 'impact': 'high'})
                        gap['missingDetails'].append({'field': '涮品种类', 'impact': 'high'})
                        gap['missingDetails'].append({'field': '蘸料', 'impact': 'medium'})
                        gap['followupPriority'] = 10

                    gaps.append(gap)
                    food_index += 1
                    break

        if not has_food:
            # 检查是否有模糊的食物描述
            for pattern_words, gap_type in PORTION_VAGUE_PATTERNS:
                if any(w in sent for w in pattern_words):
                    gaps.append({
                        'foodName': sent,
                        'foodIndex': food_index,
                        'portionConfidence': 0.2 if gap_type == 'scene' else 0.35,
                        'isComposite': gap_type == 'scene',
                        'subItems': ['锅底', '涮品', '蘸料'] if any(k in sent for k in ['火锅', '烤肉', '自助']) else [],
                        'missingDetails': [{'field': '具体食物', 'impact': 'high'}] if gap_type == 'scene' else [
                            {'field': '分量', 'impact': 'high'}],
                        'followupPriority': 10 if gap_type == 'scene' else 7,
                    })
                    food_index += 1
                    break

    return gaps


def _generate_followup_questions(gaps):
    """根据检测到的缺口生成追问问题列表"""
    questions = []

    # 按优先级排序
    sorted_gaps = sorted(gaps, key=lambda g: -g['followupPriority'])

    for gap in sorted_gaps[:4]:  # 最多处理4个食物条目
        fi = gap['foodIndex']
        fn = gap['foodName']

        # 1. 场景模糊追问（最高优先级）
        if any(w in fn for w in ['外面吃的', '外卖', '食堂', '聚餐', '火锅', '烤肉', '自助']):
            if any(w in fn for w in ['火锅']):
                questions.append({
                    'id': f'hotpot_base_{fi}',
                    'foodItemIndex': fi, 'foodName': fn,
                    'questionText': f'「{fn}」的锅底是什么？',
                    'questionType': 'detail',
                    'options': [
                        {'label': '牛油红汤', 'value': 'beef_tallow_spicy'},
                        {'label': '清汤', 'value': 'clear'},
                        {'label': '番茄', 'value': 'tomato'},
                        {'label': '菌菇', 'value': 'mushroom'},
                        {'label': '鸳鸯（红白各半）', 'value': 'yuanyang'},
                    ],
                    'priority': 'P0',
                })
                questions.append({
                    'id': f'satiation_{fi}',
                    'foodItemIndex': fi, 'foodName': fn,
                    'questionText': f'大概吃了几成饱？',
                    'questionType': 'portion',
                    'options': PORTION_OPTIONS['satiation'],
                    'priority': 'P1',
                })
            else:
                questions.append({
                    'id': f'scene_type_{fi}',
                    'foodItemIndex': fi, 'foodName': fn,
                    'questionText': f'「{fn}」具体吃的是什么类型？',
                    'questionType': 'detail',
                    'options': [
                        {'label': '🍚 盖饭/炒饭类', 'value': 'rice_dish'},
                        {'label': '🍜 面/粉类', 'value': 'noodle'},
                        {'label': '🥡 炒菜+米饭', 'value': 'stir_fry'},
                        {'label': '🍔 汉堡/快餐', 'value': 'fast_food'},
                        {'label': '🥗 轻食/沙拉', 'value': 'salad'},
                        {'label': '🍣 日料/寿司', 'value': 'japanese'},
                    ],
                    'priority': 'P0',
                })
            continue

        # 2. 分量模糊追问
        if gap['portionConfidence'] < 0.5:
            # 根据食物类型选择合适的选项
            is_drink = any(k in fn for k in ['奶茶', '咖啡', '果汁', '杯', '奶昔', '豆浆', '牛奶', '可乐', '汽水'])
            is_meat = any(k in fn for k in ['肉', '牛', '猪', '鸡', '羊', '鱼', '虾', '蟹'])
            is_rice = any(k in fn for k in ['饭', '面', '粉', '米线'])
            is_baozi = any(k in fn for k in ['包子', '饺子', '馄饨'])

            if is_drink:
                opts = PORTION_OPTIONS['drink']
            elif is_meat:
                opts = PORTION_OPTIONS['meat']
            elif is_rice:
                opts = PORTION_OPTIONS['rice']
            elif is_baozi:
                opts = PORTION_OPTIONS['baozi_size']
            else:
                opts = PORTION_OPTIONS['default']

            questions.append({
                'id': f'portion_{fi}',
                'foodItemIndex': fi, 'foodName': fn,
                'questionText': f'「{fn}」的分量大约是？',
                'questionType': 'portion',
                'options': opts,
                'priority': 'P1',
            })

        # 3. 包子/饺子馅料追问
        if any(k in fn for k in ['包子', '饺子', '馄饨', '馅饼']):
            questions.append({
                'id': f'filling_{fi}',
                'foodItemIndex': fi, 'foodName': fn,
                'questionText': f'「{fn}」是什么馅儿的？',
                'questionType': 'detail',
                'options': BAOZI_FILLINGS,
                'priority': 'P1',
            })

        # 4. 复合菜品拆解
        if gap.get('isComposite') and gap.get('subItems'):
            for sub_idx, sub_item in enumerate(gap['subItems'][:5]):
                if sub_item in ['面条', '米饭', '浇头肉类', '肉类', '浇头/配料']:
                    questions.append({
                        'id': f'decompose_{fi}_{sub_idx}',
                        'foodItemIndex': fi, 'foodName': fn,
                        'questionText': f'「{fn}」中「{sub_item}」大概占多少？',
                        'questionType': 'decompose',
                        'options': PORTION_OPTIONS['default'],
                        'priority': 'P2',
                    })

        # 5. 汤喝没喝
        if any(k in fn for k in ['面', '粉', '汤']):
            questions.append({
                'id': f'soup_{fi}',
                'foodItemIndex': fi, 'foodName': fn,
                'questionText': f'「{fn}」的汤喝了吗？',
                'questionType': 'detail',
                'options': PORTION_OPTIONS['soup_drank'],
                'priority': 'P2',
            })

    return questions[:6]  # 每轮最多 6 个问题


def _merge_answers(original_text, answers):
    """将追问回复合并到原始文本中（生成增强版描述）"""
    import re
    lines = re.split(r'[。\n；;]', original_text)
    merged_parts = []

    for qid, value in answers.items():
        parts = qid.split('_')
        if len(parts) < 2:
            continue
        idx = int(parts[-1]) if parts[-1].isdigit() else 0
        qtype = parts[0]

        if qtype == 'portion':
            portion_map = {
                'small': '小份（约80g）', 'medium': '中份（约150g）',
                'large': '大份（约250g）', 'xlarge': '超大份（约350g）',
            }
            merged_parts.append(portion_map.get(value, value))

        elif qtype == 'filling':
            filling_map = {
                'pork_scallion': '猪肉大葱馅', 'pork_cabbage': '猪肉白菜馅',
                'beef': '牛肉馅', 'three_fresh': '三鲜馅',
                'veggie_egg': '素馅（韭菜鸡蛋）', 'sweet_bean': '豆沙馅',
            }
            merged_parts.append(filling_map.get(value, value))

        elif qtype == 'soup':
            soup_map = {
                'all': '汤全喝了', 'half': '汤喝了一半',
                'sip': '汤喝了几口', 'none': '汤没喝',
            }
            merged_parts.append(soup_map.get(value, value))

        elif qtype == 'scene':
            scene_map = {
                'rice_dish': '盖饭/炒饭类', 'noodle': '面/粉类',
                'stir_fry': '炒菜+米饭', 'fast_food': '汉堡/快餐',
                'salad': '轻食/沙拉', 'japanese': '日料',
            }
            merged_parts.append(scene_map.get(value, value))

        elif qtype == 'hotpot':
            merged_parts.append(f'锅底: {value}')

        elif qtype == 'satiation':
            sat_map = {'half': '五六分饱', 'moderate': '七八分饱', 'full': '十分饱', 'stuffed': '吃撑了'}
            merged_parts.append(sat_map.get(value, value))

    if merged_parts:
        enhanced = original_text.strip() + '。补充信息：' + '，'.join(merged_parts) + '。'
    else:
        enhanced = original_text

    return {
        'original_text': original_text,
        'enhanced_text': enhanced,
        'answers_applied': len(answers),
        'added_details': merged_parts,
    }


# ============================================================
# LLM 提取代理（预留）
# ============================================================
@app.route('/api/llm/extract', methods=['POST'])
def llm_extract():
    """LLM 食物/情绪结构化提取代理（预留接口）"""
    data = request.get_json() or {}
    text = data.get('text', '')

    # 当前使用规则引擎兜底
    from scoring_engine import extract_foods_from_text, analyze_emotions
    diet = extract_foods_from_text(text)
    emotion = analyze_emotions(text)

    return jsonify({
        'success': True,
        'method': 'rule_engine',  # 未来切换为 'llm'
        'diet': diet,
        'emotion': emotion,
    })

# ============================================================
# 静态文件服务（生产模式）
# ============================================================
@app.route('/')
def serve_index():
    if os.path.exists(app.static_folder + '/index.html'):
        return send_from_directory(app.static_folder, 'index.html')
    return jsonify({'message': 'API Server Running', 'frontend': 'npm run dev'})

if __name__ == '__main__':
    print("=" * 50)
    print("🏥 亚健康监测与预警系统 — API 后端")
    print("=" * 50)
    print("📡 API: http://localhost:5001/api/")
    print("🔧 解析: POST /api/parse-xml")
    print("📊 评分: POST /api/analyze")
    print("🤖 LLM: POST /api/llm/extract")
    print("=" * 50)
    app.run(debug=True, host='0.0.0.0', port=5002)
