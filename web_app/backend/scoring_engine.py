"""
亚健康监测与预警 — 评分引擎（9 方向，基于 Prompt §4 阈值表）
"""
import math

# ============================================================
# 阈值表 — 严格来自 Cursor_Web_Prompt.md §4
# 证据等级: strong=🏥, moderate=📊, heuristic=💡
# ============================================================
THRESHOLDS = {
    "RestingHeartRate": {
        "name": "静息心率", "unit": "bpm", "reliability": "green",
        "normal": "60-80 bpm",
        "yellow": {"condition": ">80 bpm 持续", "threshold": 80, "risk": "全因死亡 HR 1.43 vs <65", "evidence": "🏥 强"},
        "orange": {"condition": "+5 bpm 长期上升", "delta": 5, "risk": "全因死亡 +12%", "evidence": "🏥 强"},
        "red": {"condition": "+10 bpm 急性", "threshold": 90, "risk": "感染前驱/炎症", "evidence": "📊 中等"},
        "ref": "Gothenburg 21年队列 n=1,798; ARIC n=15,680"
    },
    "HeartRateVariabilitySDNN": {
        "name": "HRV (SDNN)", "unit": "ms", "reliability": "yellow",
        "normal": ">100 ms 保护性（24h）",
        "yellow": {"condition": "50-100 ms（24h）", "threshold": [50, 100], "risk": "中等 CV 风险", "evidence": "📊 中等"},
        "orange": {"condition": "<50 ms（24h）", "threshold": 50, "risk": "心血管高危 ~5x", "evidence": "🏥 强"},
        "red": {"condition": "纵向下降>20%个人基线", "delta_pct": -20, "risk": "自主神经功能减退", "evidence": "💡 启发式"},
        "ref": "Task Force 1996; 2024 心衰 Meta ES=1.75",
        "aw_note": "AW 为短时程 PRV 非真正 24h HRV，推荐看趋势不看守值"
    },
    "OxygenSaturation": {
        "name": "SpO₂", "unit": "%", "reliability": "mixed",
        "normal": "95-100%",
        "yellow": {"condition": "90-94%", "threshold": [90, 94], "risk": "轻度低氧，CV 风险升高", "evidence": "🏥 强"},
        "orange": {"condition": "85-89%", "threshold": [85, 89], "risk": "中度低氧，死亡风险升高", "evidence": "🏥 强"},
        "red": {"condition": "<85% 或持续<90%", "threshold": 85, "risk": "重度低氧/急性呼吸衰竭", "evidence": "🏥 强"},
        "ref": "AASM 2023; BTS 氧疗指南 2017",
        "aw_note": "低 SpO₂ 区 (<90%) AW 偏差约 5%，离群值可达 15%"
    },
    "VO2Max": {
        "name": "VO₂max", "unit": "mL/min/kg", "reliability": "yellow",
        "normal": ">=36（45岁男）",
        "orange": {"condition": "<15（约 20x 死亡风险）", "threshold": 15, "risk": "最高死亡风险 ~20x", "evidence": "🏥 强"},
        "red": {"condition": "下降 >=1 MET", "delta": -3.5, "risk": "死亡风险显著上升", "evidence": "📊 中等"},
        "ref": "Borghi-Silva 2024; 每+1MET→死亡-14% (42项荟萃,380万观察人次)",
        "aw_note": "AW 系统性低估 4-8.5 mL/kg/min (ICC 0.47, MAPE 13-16%)"
    },
    "StepCount": {
        "name": "日均步数", "unit": "步/天", "reliability": "green",
        "normal": ">=8,000-10,000（<60岁）",
        "yellow": {"condition": "<5,000 步/天", "threshold": 5000, "risk": "活动不足", "evidence": "🏥 强"},
        "orange": {"condition": "<3,143 步/天", "threshold": 3143, "risk": "全因死亡显著性降低的最低门槛", "evidence": "🏥 强"},
        "red": {"condition": "<2,000 步/天", "threshold": 2000, "risk": "严重缺乏活动", "evidence": "🏥 强"},
        "ref": "2024 伞形综述 11篇系统综述 14个队列; Paluch 2022 Lancet n=47,471"
    },
    "HeartRateRecoveryOneMinute": {
        "name": "心率恢复 1min", "unit": "bpm 下降", "reliability": "green",
        "normal": ">=12 bpm",
        "orange": {"condition": "<12 bpm", "threshold": 12, "risk": "全因死亡 ~4x", "evidence": "🏥 强"},
        "red": {"condition": "<8 bpm", "threshold": 8, "risk": "极高 CV 死亡风险", "evidence": "🏥 强"},
        "ref": "Cole NEJM 1999 n=2,428; Nishime JAMA 2000 n=9,454",
        "aw_note": "阈值来自临床标准化运动试验，AW 为被动自动测量"
    },
    "AppleSleepingWristTemperature": {
        "name": "手腕温度", "unit": "°C 偏移", "reliability": "yellow",
        "normal": "<0.3°C 波动",
        "yellow": {"condition": ">=0.3°C 持续>=3天", "threshold": 0.3, "risk": "排卵/炎症可能", "evidence": "📊 中等"},
        "orange": {"condition": "昼夜振幅降低 1.8°C", "delta_amplitude": -1.8, "risk": "NAFLD HR 1.91, T2D HR 1.69", "evidence": "🏥 强"},
        "red": {"condition": ">=0.5°C 持续>=5天", "threshold": 0.5, "risk": "感染信号", "evidence": "📊 中等"},
        "ref": "UK Biobank PheWAS n>62,000-91,000; Natural Cycles+AW 2024"
    },
    "RespiratoryRate": {
        "name": "睡眠呼吸频率", "unit": "bpm", "reliability": "red",
        "normal": "12-20 bpm",
        "yellow": {"condition": ">=21 bpm", "threshold": 21, "risk": "轻度呼吸急促", "evidence": "💡 启发式"},
        "orange": {"condition": ">=25 bpm", "threshold": 25, "risk": "呼吸窘迫可能", "evidence": "📊 中等"},
        "ref": "AASM 指南",
        "aw_note": "3 项 2024 独立研究无可用连续 RR 数据"
    },
    "EnvironmentalAudioExposure": {
        "name": "环境噪音", "unit": "dB", "reliability": "red",
        "normal": "<50 dB",
        "yellow": {"condition": ">=53 dB Lden", "threshold": 53, "risk": "MI 风险 ~1.06/10dB", "evidence": "🏥 强"},
        "orange": {"condition": ">=80 dB(A)", "threshold": 80, "risk": "即时听力保护", "evidence": "🏥 强"},
        "ref": "WHO 2018 欧洲噪声指南; Münzel 2021 Nat Rev Cardiol"
    },
    "WalkingHeartRateAverage": {
        "name": "步行平均心率", "unit": "bpm", "reliability": "green",
        "normal": "90-115（45岁男）",
        "yellow": {"condition": ">120 bpm", "threshold": 120, "risk": "心血管储备下降", "evidence": "💡 启发式"},
        "orange": {"condition": ">130 bpm", "threshold": 130, "risk": "显著异常", "evidence": "📊 中等"},
        "ref": "Apple Watch walking HR aggregation"
    },
    "ActiveEnergyBurned": {
        "name": "活动能量", "unit": "kcal/天", "reliability": "green",
        "normal": ">=300 kcal",
        "yellow": {"condition": "<200 kcal/天", "threshold": 200, "risk": "活动不足", "evidence": "💡 启发式"},
        "orange": {"condition": "<100 kcal/天", "threshold": 100, "risk": "严重静坐", "evidence": "📊 中等"},
        "ref": "WHO 2020: >=150分钟/周中等强度→死亡-31%"
    },
    "AppleWalkingSteadiness": {
        "name": "步行稳定性", "unit": "%", "reliability": "yellow",
        "normal": ">0.8",
        "yellow": {"condition": "<0.8", "threshold": 0.8, "risk": "跌倒风险（65+）", "evidence": "📊 中等"},
        "ref": "iPhone motion sensors; ICC 0.47-0.64"
    },
    "SleepHours": {
        "name": "总睡眠时间", "unit": "小时", "reliability": "yellow",
        "normal": "7-8 小时",
        "yellow": {"condition": "<6 小时（长期）", "threshold": 6, "risk": "全因死亡率升高 HR 1.12-1.30", "evidence": "🏥 强"},
        "orange": {"condition": ">9 小时（长期）", "threshold": 9, "risk": "U 形关系 HR 1.30+", "evidence": "🏥 强"},
        "ref": "多个大型荟萃分析"
    },
    "DeepSleepPercent": {
        "name": "深睡比例", "unit": "%", "reliability": "yellow",
        "normal": "15-23%",
        "yellow": {"condition": "<15%（<65岁）", "threshold": 15, "risk": "可能提示抑郁/睡眠呼吸暂停", "evidence": "💡 启发式"},
        "ref": "AASM 指南",
        "aw_note": "AW 深睡平均低估约 43 分钟"
    },
    "SleepEfficiency": {
        "name": "睡眠效率", "unit": "%", "reliability": "yellow",
        "normal": ">=85%",
        "yellow": {"condition": "<85%", "threshold": 85, "risk": "碎片化睡眠，炎症/CV风险", "evidence": "📊 中等"},
        "ref": "AASM 共识"
    },
}

# ============================================================
# 饮食嘌呤评分
# ============================================================
PURINE_FOODS = {
    "红肉": {"keywords": ["牛肉","猪肉","羊肉","牛排","红烧肉","烤肉","叉烧","培根","火腿","香肠","排骨","牛腩","牛腱","卤肉","猪蹄","猪肘","回锅肉"], "score": 3, "or_gout": 1.32},
    "内脏": {"keywords": ["猪肝","牛肝","鸡肝","鹅肝","腰子","猪腰","牛腰","脑花","猪脑","大肠","猪肚","牛肚","毛肚","百叶"], "score": 5, "or_gout": 1.32},
    "海鲜": {"keywords": ["虾","蟹","螃蟹","龙虾","贝","扇贝","蛤蜊","牡蛎","生蚝","鱿鱼","墨鱼","章鱼","海参","鲍鱼","三文鱼","金枪鱼","沙丁鱼","带鱼","鱼籽","虾仁"], "score": 3, "or_gout": 1.29},
    "啤酒": {"keywords": ["啤酒","精酿","扎啤","生啤","黑啤","百威","青岛","雪花","科罗娜","喜力"], "score": 4, "or_gout": 1.60},
    "高度酒": {"keywords":["白酒","茅台","五粮液","二锅头","威士忌","白兰地","朗姆酒","伏特加","金酒","龙舌兰","清酒","烧酒","高粱酒"],"score":3,"or_gout":1.60},
    "红酒": {"keywords":["红酒","葡萄酒","干红","干白","香槟","起泡酒"],"score":1,"or_gout":1.60},
    "含糖饮料": {"keywords":["可乐","雪碧","芬达","汽水","奶茶","奶盖","含糖饮料","运动饮料","功能饮料","冰红茶","冰糖雪梨"],"score":3,"or_gout":1.65},
    "高果糖水果": {"keywords":["芒果","荔枝","龙眼","榴莲","葡萄","提子","无花果","枣","柿子"],"score":1},
}

PROTECTIVE_FOODS = {
    "蔬菜": {"keywords":["青菜","白菜","菠菜","生菜","西兰花","花椰菜","胡萝卜","番茄","西红柿","黄瓜","茄子","青椒","芹菜","韭菜","豆芽","蘑菇","木耳","沙拉"],"score":-1,"or_hyperuricemia":0.78},
    "奶制品": {"keywords":["牛奶","酸奶","奶酪","芝士","奶","优格","低脂奶","脱脂奶"],"score":-2,"or_hyperuricemia":0.69},
    "咖啡": {"keywords":["咖啡","美式","拿铁","卡布奇诺","浓缩咖啡","黑咖啡","冷萃"],"score":-2,"or_gout":0.56},
    "豆制品": {"keywords":["豆腐","豆浆","豆干","豆皮","腐竹","毛豆","黄豆","纳豆"],"score":-1,"or_gout":0.86},
    "坚果": {"keywords":["核桃","杏仁","腰果","开心果","花生","瓜子","松子","榛子"],"score":-1,"or_hyperuricemia":0.75},
    "茶": {"keywords":["绿茶","红茶","乌龙茶","普洱茶","白茶","花茶","菊花茶","铁观音","龙井"],"score":-1,"or_gout":0.83},
}

EMOTION_KEYWORDS = {
    "焦虑/紧张": {"keywords":["焦虑","紧张","心慌","不安","担心","担忧","忐忑","恐慌"],"score":-2},
    "抑郁/低落": {"keywords":["抑郁","低落","难过","悲伤","沮丧","绝望","无力","空虚","不想动"],"score":-3},
    "烦躁/易怒": {"keywords":["烦躁","易怒","暴怒","生气","愤怒","发火","脾气大","不耐烦"],"score":-2},
    "平静/放松": {"keywords":["平静","放松","舒适","安逸","舒心","从容","淡定"],"score":2},
    "愉快/满足": {"keywords":["愉快","开心","高兴","满足","幸福","快乐","兴奋","期待","喜悦"],"score":3},
    "疲劳/乏力": {"keywords":["疲劳","乏力","累","困","没精神","疲惫","倦怠","浑身无力"],"score":-1},
    "脑雾/注意力差": {"keywords":["脑雾","注意力差","走神","反应慢","记性差","健忘","思维迟缓"],"score":-2},
    "疼痛/不适": {"keywords":["痛","疼","酸","胀","不舒服","难受","关节","脚趾","膝盖","腰疼"],"score":-1},
}

GI_SYMPTOMS = {"腹胀":["腹胀","肚子胀","胀气"],"腹痛":["腹痛","肚子痛","胃痛","绞痛"],"腹泻":["腹泻","拉肚子","水样便"],"便秘":["便秘","大便困难"],"反酸":["反酸","烧心","胃灼热"],"恶心":["恶心","想吐","反胃"]}
FODMAP_LIST = ["洋葱","大蒜","韭菜","葱","豆类","扁豆","鹰嘴豆","芸豆","牛奶","酸奶","冰淇淋","苹果","梨","西瓜","芒果","樱桃","小麦","面条","面包","大麦","蜂蜜"]


# ============================================================
# 阈值评估
# ============================================================
def evaluate_single_metric(metric_key, value):
    th = THRESHOLDS.get(metric_key)
    if not th or value is None: return {"status":"no_data","color":"gray","detail":"无数据","risk":"","evidence":""}

    def _check(tier, default_color):
        t = th.get(tier)
        if not isinstance(t, dict) or t.get('threshold') is None: return None
        tv = t['threshold']
        if isinstance(tv, list):
            if value < tv[0] or value > tv[1]: return {"status":tier,"color":default_color,"detail":f"{value:.1f} 不在 [{tv[0]},{tv[1]}]","risk":t.get('risk',''),"evidence":t.get('evidence','')}
        elif value > tv: return {"status":tier,"color":default_color,"detail":f"{value:.1f} > {tv}","risk":t.get('risk',''),"evidence":t.get('evidence','')}
        return None

    for tier, color in [("red","red"),("orange","orange"),("yellow","yellow")]:
        r = _check(tier, color)
        if r: return r
    return {"status":"normal","color":"green","detail":f"{value:.1f} 正常","risk":"","evidence":""}

def evaluate_all_metrics(metrics_dict):
    results = []
    for mkey, value in metrics_dict.items():
        th = THRESHOLDS.get(mkey, {})
        r = evaluate_single_metric(mkey, value)
        results.append({
            'reliability': th.get('reliability','unknown'), 'metric': th.get('name',mkey),
            'unit': th.get('unit',''), 'normal': str(th.get('normal','')), 'value': value,
            'status': r['status'], 'color': r['color'], 'detail': r['detail'],
            'risk': r.get('risk',''), 'evidence': r.get('evidence',''), 'aw_note': th.get('aw_note',''),
        })
    return results


# ============================================================
# 饮食/情绪提取
# ============================================================
def extract_foods_from_text(text):
    risk_items, protective_items = [], []
    for cat, info in PURINE_FOODS.items():
        for kw in info['keywords']:
            if kw in text:
                cnt = text.count(kw)
                risk_items.append({'category':cat,'food':kw,'count':cnt,'score':info['score']*cnt,'or_gout':info.get('or_gout')})
    for cat, info in PROTECTIVE_FOODS.items():
        for kw in info['keywords']:
            if kw in text:
                cnt = text.count(kw)
                protective_items.append({'category':cat,'food':kw,'count':cnt,'score':info['score']*cnt})
    total_risk = sum(i['score'] for i in risk_items)
    total_protect = sum(i['score'] for i in protective_items)
    net = total_risk + total_protect
    if net >= 8: lvl = "red"
    elif net >= 5: lvl = "orange"
    elif net >= 1: lvl = "yellow"
    else: lvl = "green"
    return {'total_risk':total_risk,'total_protect':total_protect,'net_score':net,'risk_level':lvl,'risk_items':risk_items,'protective_items':protective_items}

def analyze_emotions(text):
    emotions = []
    for etype, info in EMOTION_KEYWORDS.items():
        for kw in info['keywords']:
            if kw in text: emotions.append({'type':etype,'keyword':kw,'score':info['score']}); break
    overall = sum(e['score'] for e in emotions)
    signals = []
    if any(w in text for w in ["失眠","入睡困难","早醒","多梦"]): signals.append("睡眠质量差→尿酸↑")
    if any(w in text for w in ["喝酒","应酬","聚会","喝多了"]): signals.append("饮酒事件→尿酸↑↑")
    if any(w in text for w in ["跑步","打球","健身","锻炼"]): signals.append("运动事件→保护")
    return {'emotions':emotions,'overall_score':overall,'signals':signals}


# ============================================================
# 9 方向评估
# ============================================================
def _calc_bmi(w, h): return w/((h/100)**2) if h>0 else 22

def assess_uric_acid(d):
    score=0.0; risks=[]; protects=[]; age=d.get('age',45); sex=d.get('sex','male')
    w=d.get('weight_kg',70); h=d.get('height_cm',170); bmi=_calc_bmi(w,h)
    if sex=='male': score+=15; risks.append("男性（基线风险 2-3x）")
    score+=max(0,(age-30)*0.3)
    if bmi>=28: score+=20; risks.append(f"BMI {bmi:.1f}>=28（肥胖）")
    elif bmi>=25: score+=12; risks.append(f"BMI {bmi:.1f}>=25（超重）")
    elif bmi>=24: score+=6
    wg=w-59
    if wg>25: score+=15; risks.append(f"体重+{wg:.0f}kg（代谢风险显著）")
    elif wg>10: score+=8
    hrv=d.get('hrv_sdnn',50)
    if hrv<15: score+=15; risks.append(f"HRV {hrv:.0f}ms<15ms")
    elif hrv<30: score+=10; risks.append(f"HRV {hrv:.0f}ms<30ms（高CV风险）")
    elif hrv<50: score+=4
    else: protects.append(f"HRV {hrv:.0f}ms>50ms")
    vo2t=d.get('vo2max_trend',0)
    if vo2t<-3: score+=10; risks.append(f"VO₂max 下降 {abs(vo2t):.1f}")
    elif vo2t<-1.5: score+=5
    rhr=d.get('resting_hr',70)
    if rhr>80: score+=10; risks.append(f"RHR {rhr:.0f}>80")
    elif rhr>75: score+=4
    spo2=d.get('spo2',98)
    if spo2<92: score+=8; risks.append(f"SpO₂ {spo2:.0f}%<92%")
    elif spo2<95: score+=3
    steps=d.get('steps',8000)
    if steps<3143: score+=10; risks.append(f"步数 {steps:.0f}<3,143")
    elif steps<5000: score+=5
    diet_score=d.get('diet_net_score',0)
    if diet_score>=8: score+=20; risks.append(f"嘌呤分{diet_score:.0f}>=8")
    elif diet_score>=5: score+=12
    elif diet_score>0: score+=5
    else: protects.append("饮食嘌呤控制良好")
    emo=abs(d.get('emotion_score',0))
    if emo>=2.5: score+=8
    elif emo>=1.5: score+=4
    score=min(score,100)
    if score>=60: lvl,ua="red","可能>480 μmol/L（高风险）"
    elif score>=35: lvl,ua="orange","可能360-480 μmol/L（中风险）"
    elif score>=15: lvl,ua="yellow","可能300-360 μmol/L（关注）"
    else: lvl,ua="green","可能<300 μmol/L（低风险）"
    return {'risk_score':round(score,1),'risk_level':lvl,'estimated_ua_range':ua,'risk_factors':risks,'protective_factors':protects}

def assess_metabolic(d):
    score=0; items=[]; bmi=_calc_bmi(d.get('weight_kg',70),d.get('height_cm',170))
    if bmi>=28: score+=3; items.append(f"BMI {bmi:.1f}>=28")
    elif bmi>=25: score+=2
    rhr=d.get('resting_hr',70)
    if rhr>80: score+=2; items.append(f"RHR {rhr:.0f}>80")
    hrv=d.get('hrv_sdnn',50)
    if hrv<30: score+=1; items.append(f"HRV {hrv:.0f}<30ms")
    vo2t=d.get('vo2max_trend',0)
    if vo2t<-3: score+=2; items.append(f"VO₂max 显著下降")
    steps=d.get('steps',8000)
    if steps<5000: score+=1
    if d.get('temp_amplitude',2.0)<1.8: score+=1; items.append("温度振幅<1.8°C")
    lvl="red" if score>=6 else ("orange" if score>=4 else ("yellow" if score>=2 else "green"))
    return {'risk_score':score,'risk_level':lvl,'risk_items':items}

def assess_nafld(d):
    score=0; items=[]; bmi=_calc_bmi(d.get('weight_kg',70),d.get('height_cm',170))
    if bmi>=28: score+=30; items.append(f"BMI {bmi:.1f}>=28（NAFLD~80%）")
    elif bmi>=25: score+=15
    ta=d.get('temp_amplitude',2.0)
    if ta<1.0: score+=25; items.append(f"温度振幅{ta:.1f}°C<1.0（NAFLD HR 1.91）")
    elif ta<1.8: score+=10; items.append(f"温度振幅{ta:.1f}°C<1.8")
    spo2=d.get('spo2',98)
    if spo2<92: score+=15; items.append(f"SpO₂ {spo2:.0f}%<92%")
    if d.get('diet_fructose',0)>=6: score+=20; items.append("高果糖摄入")
    elif d.get('diet_fructose',0)>=3: score+=10
    if d.get('vo2max_trend',0)<-2: score+=10
    lvl="red" if score>=50 else ("orange" if score>=30 else ("yellow" if score>=20 else "green"))
    return {'risk_score':score,'risk_level':lvl,'risk_items':items}

def assess_iron(d):
    score=0; items=[]
    vo2t=d.get('vo2max_trend',0)
    if vo2t<-3: score+=25; items.append(f"VO₂max 降{abs(vo2t):.1f}")
    elif vo2t<-1.5: score+=12
    whr=d.get('walking_hr',100)
    if whr>120: score+=15; items.append(f"步行HR {whr:.0f}>120")
    elif whr>110: score+=8
    if d.get('steps',8000)>5000 and whr>115: score+=10; items.append("步数正常但步行HR偏高→代偿")
    if d.get('iron_intake',5)<3: score+=12; items.append("铁摄入不足")
    lvl="red" if score>=35 else ("orange" if score>=20 else ("yellow" if score>=15 else "green"))
    return {'risk_score':score,'risk_level':lvl,'risk_items':items}

def assess_gi(d):
    score=0; items=[]
    if d.get('fodmap_hits'): score+=10; items.append(f"高FODMAP: {', '.join(d['fodmap_hits'][:5])}")
    if d.get('gi_symptoms'): score+=15*len(d['gi_symptoms']); items.append(f"症状: {', '.join(d['gi_symptoms'])}")
    if d.get('hrv_sdnn',50)<20: score+=10; items.append(f"HRV {d['hrv_sdnn']:.0f}<20ms")
    lvl="red" if score>=30 else ("orange" if score>=20 else ("yellow" if score>=10 else "green"))
    return {'risk_score':score,'risk_level':lvl,'risk_items':items}

def assess_sports(d):
    vo2=d.get('vo2max',36); lvl="优秀" if vo2>=42 else ("良好" if vo2>=37 else ("平均" if vo2>=32 else "偏低"))
    rec=[]
    ht=d.get('hrv_trend_7d',0)
    if ht<-5: rec.append("HRV显著下降→建议休息日")
    elif ht<-2: rec.append("HRV轻度下降→注意恢复")
    else: rec.append("HRV稳定→恢复良好")
    rt=d.get('rhr_trend_7d',0)
    if rt>5: rec.append("RHR上升>5bpm→过度训练")
    elif rt>2: rec.append("RHR轻度上升")
    else: rec.append("RHR稳定")
    return {'vo2max':vo2,'vo2max_level':lvl,'recovery':rec}

def assess_mental(d):
    score=0; sigs=[]; hrv=d.get('hrv_sdnn',50)
    if hrv<15: score+=30; sigs.append(f"HRV极低({hrv:.0f}ms)→抑郁/焦虑风险")
    elif hrv<20: score+=20; sigs.append(f"HRV低({hrv:.0f}ms)→慢性压力")
    elif hrv<30: score+=10; sigs.append(f"HRV偏低({hrv:.0f}ms)")
    steps=d.get('steps',8000)
    if steps<3000: score+=20; sigs.append("步数极低→行为退缩")
    elif steps<5000: score+=8
    if d.get('rhr_trend_7d',0)>5: score+=10; sigs.append("RHR上升→慢性压力")
    emo=abs(d.get('emotion_score',0))
    if emo>=2.5: score+=15; sigs.append("情绪负分高")
    elif emo>=1.5: score+=7
    lvl="red" if score>=50 else ("orange" if score>=30 else ("yellow" if score>=25 else "green"))
    return {'risk_score':score,'risk_level':lvl,'signals':sigs}

def assess_brain_fog(d):
    """脑雾/认知功能评估（Prompt §6.8）"""
    score=0; items=[]
    deep_sleep=d.get('deep_sleep_pct',18)
    if deep_sleep<15: score+=20; items.append(f"深睡比例{deep_sleep:.0f}%<15%")
    elif deep_sleep<18: score+=8
    if d.get('dha_intake',300)<250: score+=15; items.append("DHA摄入<250mg/天")
    if d.get('hydration_ok',True)==False: score+=10; items.append("水合不足")
    if d.get('breakfast_protein',True)==False: score+=8; items.append("早餐蛋白质不足")
    hrv=d.get('hrv_sdnn',50)
    if hrv<30: score+=10; items.append(f"HRV偏低{hrv:.0f}ms")
    lvl="red" if score>=40 else ("orange" if score>=25 else ("yellow" if score>=15 else "green"))
    return {'risk_score':score,'risk_level':lvl,'risk_items':items}


# ============================================================
# 综合入口
# ============================================================
def full_analysis(form_data):
    fd=form_data
    age=int(fd.get('age',45)); sex=fd.get('sex','male')
    height=float(fd.get('height_cm',180)); weight=float(fd.get('weight_kg',88))
    transcript=fd.get('transcript',''); bmi=_calc_bmi(weight,height)

    aw={}
    for k in ['RestingHeartRate','HeartRateVariabilitySDNN','VO2Max','OxygenSaturation','RespiratoryRate','StepCount','WalkingHeartRateAverage','HeartRateRecoveryOneMinute','ActiveEnergyBurned','TimeInDaylight','EnvironmentalAudioExposure','AppleWalkingSteadiness','AppleSleepingWristTemperature']:
        fk={'RestingHeartRate':'resting_hr','HeartRateVariabilitySDNN':'hrv_sdnn','VO2Max':'vo2max','OxygenSaturation':'spo2','RespiratoryRate':'respiratory_rate','StepCount':'steps','WalkingHeartRateAverage':'walking_hr','HeartRateRecoveryOneMinute':'hr_recovery','ActiveEnergyBurned':'active_energy','TimeInDaylight':'daylight_min','EnvironmentalAudioExposure':'noise_db','AppleWalkingSteadiness':'walking_steadiness','AppleSleepingWristTemperature':'temp_offset'}.get(k,k.lower())
        aw[k]=float(fd.get(fk,0))

    threshold_results=evaluate_all_metrics(aw)
    diet=extract_foods_from_text(transcript)
    emotion=analyze_emotions(transcript)
    fodmap_hits=[kw for kw in FODMAP_LIST if kw in transcript]
    gi_hits=[st for st,kws in GI_SYMPTOMS.items() if any(kw in transcript for kw in kws)]

    d={'age':age,'sex':sex,'weight_kg':weight,'height_cm':height,
       'resting_hr':aw['RestingHeartRate'],'hrv_sdnn':aw['HeartRateVariabilitySDNN'],
       'vo2max':aw['VO2Max'],'vo2max_trend':float(fd.get('vo2max_trend',0)),
       'spo2':aw['OxygenSaturation'],'steps':aw['StepCount'],
       'walking_hr':aw['WalkingHeartRateAverage'],'hr_recovery':aw['HeartRateRecoveryOneMinute'],
       'temp_offset':aw['AppleSleepingWristTemperature'],'temp_amplitude':float(fd.get('temp_amplitude',2.0)),
       'diet_net_score':diet['net_score'],'diet_fructose':float(fd.get('diet_fructose',0)),
       'iron_intake':float(fd.get('iron_intake',5)),'emotion_score':emotion['overall_score'],
       'hrv_trend_7d':float(fd.get('hrv_trend_7d',0)),'rhr_trend_7d':float(fd.get('rhr_trend_7d',0)),
       'fodmap_hits':fodmap_hits,'gi_symptoms':gi_hits,
       'deep_sleep_pct':float(fd.get('deep_sleep_pct',18)),'dha_intake':float(fd.get('dha_intake',300)),
       'hydration_ok':fd.get('hydration_ok','true')=='true','breakfast_protein':fd.get('breakfast_protein','true')=='true'}

    uric=assess_uric_acid(d); metabolic=assess_metabolic(d); nafld=assess_nafld(d)
    iron=assess_iron(d); gi=assess_gi(d); sports=assess_sports(d)
    mental=assess_mental(d); brain_fog=assess_brain_fog(d)

    all_warnings=[]
    for r in threshold_results:
        if r['status'] in ('red','orange','yellow'): all_warnings.append((r['status'],r['metric'],r['risk']))
    for name,res in [("高尿酸",uric),("代谢综合征",metabolic),("NAFLD",nafld),("贫血",iron),("胃肠",gi),("心理",mental),("脑雾",brain_fog)]:
        if res['risk_level'] in ('red','orange','yellow'): all_warnings.append((res['risk_level'],name,res['risk_level']))

    red_n=sum(1 for w in all_warnings if w[0]=='red')
    orange_n=sum(1 for w in all_warnings if w[0]=='orange')
    yellow_n=sum(1 for w in all_warnings if w[0]=='yellow')

    if red_n>=2: overall="red"
    elif red_n>=1 or orange_n>=3: overall="orange"
    elif orange_n>=1 or yellow_n>=3: overall="yellow"
    else: overall="green"

    sleep_h=float(fd.get('sleep_hours',7.5))
    radar={
        "高尿酸/痛风":uric['risk_score'],
        "代谢综合征":metabolic['risk_score']*11,
        "NAFLD 脂肪肝":nafld['risk_score'],
        "缺铁性贫血":iron['risk_score']*1.4,
        "胃肠问题":max(gi['risk_score']*2,5),
        "运动表现":max(0,100-(sports['vo2max']-25)*5),
        "心理健康":mental['risk_score']*1.2,
        "脑雾/认知":brain_fog['risk_score']*1.5,
        "睡眠健康":10 if sleep_h<6 or sleep_h>9 else (25 if sleep_h<7 or sleep_h>8 else 15),
    }

    return {
        'overall_level':overall,'red_count':red_n,'orange_count':orange_n,'yellow_count':yellow_n,
        'bmi':round(bmi,1),'sleep_hours':sleep_h,
        'threshold_results':threshold_results,'diet':diet,'emotion':emotion,
        'uric_acid':uric,'metabolic':metabolic,'nafld':nafld,
        'iron_deficiency':iron,'gi_issues':gi,'sports':sports,
        'mental_health':mental,'brain_fog':brain_fog,
        'radar':radar,'all_warnings':all_warnings,
    }
