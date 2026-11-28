# KITTI 示例素材

来源：Andreas Geiger、Philip Lenz、Christoph Stiller、Raquel Urtasun 等，The KITTI Vision Benchmark Suite。
[Tracking 数据](https://www.cvlibs.net/datasets/kitti/eval_tracking.php) · [官方许可声明](https://www.cvlibs.net/datasets/kitti/) · [CC BY-NC-SA 3.0](https://creativecommons.org/licenses/by-nc-sa/3.0/)

本目录的六段街景视频及衍生标注以 CC BY-NC-SA 3.0 提供。使用左彩色相机序列，隔帧采样至 5 fps，缩放至 960 像素宽，重新编码为无声 MP4。相对时间从各视频首帧起算。每段长 6 秒，起始源帧分别是 0000/80、0002/40、0003/0、0012/0、0017/0、0018/0。前三条用于开发，后三条用于留出评测。

truth.csv 逐类合并连续存在的标注帧，只将 Car 映射到 car、Pedestrian 映射到 person。其他 KITTI 类别不作为这两类真值。真实街景中的骑车人等可能被 COCO 模型检测为 person；这属于两个类别体系的差异。样本是教学子集，结果不代表完整基准表现。

