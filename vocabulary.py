"""Search vocabulary shared by the detector, indexer and media catalogue."""

import re
import unicodedata

# COCO class index, stable API label, display name and searchable aliases.
OBJECTS = (
    (0, "person", "行人", "人 人物 人员 路人 people pedestrian pedestrians"),
    (1, "bicycle", "自行车", "单车 脚踏车 bike bikes bicycles"),
    (2, "car", "汽车", "车 轿车 小汽车 小轿车 车辆 cars vehicle"),
    (3, "motorcycle", "摩托车", "摩托 机车 motorbike motorcycles"),
    (4, "airplane", "飞机", "客机 航空器 aeroplane planes plane"),
    (5, "bus", "公交车", "公交 巴士 公共汽车 大巴 buses"),
    (6, "train", "火车", "列车 铁路列车 trains"),
    (7, "truck", "卡车", "货车 大货车 trucks lorry"),
    (8, "boat", "船", "船只 小船 船艇 boats"),
    (9, "traffic light", "红绿灯", "信号灯 交通灯"),
    (13, "bench", "长椅", "长凳 公园长椅 benches"),
    (14, "bird", "鸟", "鸟类 飞鸟 小鸟 鸟儿 birds"),
    (15, "cat", "猫", "猫咪 小猫 猫猫 cats"),
    (16, "dog", "狗", "犬 狗狗 小狗 犬类 dogs"),
    (17, "horse", "马", "马匹 马儿 horses"),
    (18, "sheep", "绵羊", "羊 羊群"),
    (19, "cow", "牛", "奶牛 黄牛 牛群 cows cattle"),
    (20, "elephant", "大象", "象 elephants"),
    (21, "bear", "熊", "熊类 bears"),
    (24, "backpack", "背包", "书包 双肩包 backpacks"),
    (25, "umbrella", "雨伞", "伞 阳伞 umbrellas"),
    (26, "handbag", "手提包", "手袋 拎包 handbags"),
    (28, "suitcase", "行李箱", "旅行箱 拉杆箱 suitcases"),
    (29, "frisbee", "飞盘", "飞碟盘 frisbees"),
    (30, "skis", "双板滑雪板", "双板 雪橇板"),
    (31, "snowboard", "单板滑雪板", "雪板 单板 snowboards"),
    (32, "sports ball", "运动球", "球 球类 皮球 ball balls"),
    (33, "kite", "风筝", "纸鸢 kites"),
    (36, "skateboard", "滑板", "skateboards"),
    (37, "surfboard", "冲浪板", "浪板 surfboards"),
    (38, "tennis racket", "网球拍", "球拍 网拍 racket racquet"),
    (39, "bottle", "瓶子", "瓶 饮料瓶 水瓶 酒瓶 bottles"),
    (41, "cup", "杯子", "水杯 茶杯 cups"),
    (56, "chair", "椅子", "椅 座椅 木椅 chairs"),
)
LABELS = {i: key for i, key, _, _ in OBJECTS}
ZH = {key: name for _, key, name, _ in OBJECTS}
PAIR = "person+car"
PAIRS = {
    f"person+{key}": ("person", key)
    for key in (
        "car",
        "bicycle",
        "motorcycle",
        "bus",
        "train",
        "boat",
        "dog",
        "cat",
        "horse",
        "backpack",
        "skateboard",
        "snowboard",
        "surfboard",
        "kite",
        "tennis racket",
        "sports ball",
        "umbrella",
    )
}
GROUPS = {
    "动物": "bird cat dog horse sheep cow elephant bear".split(),
    "交通工具": "bicycle car motorcycle airplane bus train truck boat".split(),
    "运动器材": [
        "frisbee",
        "skis",
        "snowboard",
        "sports ball",
        "kite",
        "skateboard",
        "surfboard",
        "tennis racket",
    ],
    "随身物品": ["backpack", "umbrella", "handbag", "suitcase"],
    "家具": ["chair", "bench"],
    "饮具": ["cup", "bottle"],
}

# Curated sequence-level topics, assigned by the DAVIS importer, independent of filenames on upload.
TOPICS = {
    "骑行": ("骑车 自行车运动 cycling", "bike-packing bmx-trees bmx-bumps"),
    "舞蹈": ("跳舞 dance dancing", "breakdance dance-twirl"),
    "汽车漂移": ("漂移 赛车漂移 drifting", "drift-turn"),
    "马术": ("骑马 马术障碍 horsejump", "horsejump-high horsejump-low"),
    "冲浪": ("海上冲浪 surfing", "surf miami-surf kite-surf"),
    "滑板运动": ("玩滑板 skateboarding", "skate-park longboard"),
    "单板滑雪": ("滑雪 snowboarding", "snowboard"),
    "网球": ("打网球 tennis", "tennis"),
    "足球": ("踢球 足球运动 soccer football", "soccerball kid-football"),
    "摩托越野": ("越野摩托 motocross", "motocross-jump"),
    "拳击": ("打拳 boxing", "boxing-fisheye"),
    "柔道": ("judo", "judo"),
    "跑酷": ("parkour", "parkour"),
    "轮滑": ("滑旱冰 rollerblading", "rollerblade"),
    "滑翔伞": ("滑翔 paragliding", "paragliding"),
    "水鸟": ("水禽", "blackswan flamingo mallard-fly mallard-water"),
    "黑天鹅": ("天鹅", "blackswan"),
    "火烈鸟": ("红鹳", "flamingo"),
    "野鸭": ("绿头鸭", "mallard-fly mallard-water"),
}
ALIASES = {alias: key for _, key, name, words in OBJECTS for alias in (key, name, *words.split())}
ALIASES.update({k: k for k in GROUPS})
ALIASES.update({"动物类": "动物", "交通": "交通工具", "运动装备": "运动器材"})
for name, (words, _) in TOPICS.items():
    ALIASES.update({word: name for word in (name, *words.split())})


def display_label(key):
    return "和".join(ZH[part] for part in key.split("+"))


def parse_label_query(raw):
    term = " ".join(unicodedata.normalize("NFKC", raw or "").strip().lower().split())
    if not term:
        return None, True
    term = re.sub(r"^(?:帮我找找|帮我找|我想找|我想看|找一下|查找|搜索|寻找|找找|找)", "", term).strip()
    term = re.sub(r"^(?:含有|包含|有)", "", term).strip()
    term = re.sub(r"(?:的)?(?:视频片段|片段|视频|镜头|画面)$", "", term).strip()
    term = re.sub(r"(?:同时出现|一起出现|同框)$", "", term).strip()
    if term in ("全部", "所有", "all"):
        return None, True
    if term in ALIASES:
        return ALIASES[term], True
    if term == "人车":
        return PAIR, True
    parts = re.split(r"\s*(?:和|与|跟|\+|\band\b)\s*", term)
    if len(parts) == 2:
        keys = {ALIASES.get(p) for p in parts}
        for label, pair in PAIRS.items():
            if keys == set(pair):
                return label, True
    return None, False
