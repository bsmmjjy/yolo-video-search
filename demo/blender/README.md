# Blender 演示片与椅子微调实验

在 ClipPulse 的素材库上传 [9 秒合辑](studio-reel.mp4)，用默认的 2 Hz 建索引，按来源视频筛选 studio-reel.mp4。输入“瓶子”“椅子”“自行车”即可分别定位三个镜头。原片为 768 × 432、24 fps、无声 H.264。首次打开命中段时后端生成带框预览。

| 镜头 | 独立视频 | 可编辑模型与相机动画 | 合辑实测索引 |
| --- | --- | --- | --- |
| 双瓶饮料，镜头横移展示瓶身标签 | [MP4](citrus-bottles.mp4) | [Blender 场景](citrus-bottles.blend) | 0.00–3.00 秒，bottle |
| 木椅，绕拍展示椅背和椅腿 | [MP4](spindle-chair.mp4) | [Blender 场景](spindle-chair.blend) | 3.00–6.00 秒，chair |
| 自行车，横移展示车架与轮组 | [MP4](city-bicycle.mp4) | [Blender 场景](city-bicycle.blend) | 6.00–9.00 秒，bicycle |

三个场景使用 Blender 5.0 建模、Cycles 渲染。实际建库使用发布版 YOLOv8n；另以每帧一次复查，三个镜头各有 72/72 帧检出对应类别。该计数按类别出现统计，双瓶镜头只要求该帧至少检出一个瓶子。每段来自单一模型场景与相机运动，空间泛化需用真实照片或真实视频另行验证。

从仓库根目录重制，输出目录由执行者指定。

~~~shell
blender -b --factory-startup --python-exit-code 1 -P scripts/make_blender_demos.py -- .cache/blender-shots
python scripts/encode_blender_demos.py .cache/blender-shots/frames .cache/blender-videos
~~~

## 真实照片检查

从 COCO 2017 validation 按图像 ID 升序，对每类取最前 24 张含目标、24 张不含目标的照片，排除该类带 crowd 标记的图像。三组去重后共 90 张；测试固定使用项目 0.25 阈值。预测按分数降序，与同类别标注框在 IoU ≥ 0.5 时一对一匹配。

| 类别 | 至少一个正确框的正样本照片 | 正确框 | 错误框 | 漏框 |
| --- | ---: | ---: | ---: | ---: |
| 自行车 | 12/24 | 14 | 3 | 42 |
| 瓶子 | 12/24 | 16 | 9 | 43 |
| 椅子 | 11/24 | 22 | 10 | 38 |

## 定向训练

选椅子做小样本监督微调。冻结 YOLOv8n 主干、定位分支和其他类别权重，只更新三个尺度上椅子类别的最后一层投影。每个尺度从预训练权重出发，对正锚点、困难负样本与随机背景拟合逻辑回归，将修正量的 10% 混入原权重。训练时只读取 160 张真实照片（80 正、80 负）。这些照片与上面的探索集、第一次检验的 80 张照片、更大复查组的 160 张照片均按图像 ID 隔离。各组来自同一 COCO 验证分区；研究结果仅作本项目组件对比，不作为官方 COCO 验证分数发布。

下载 COCO 标注并解压，脚本按所需的 ID 下载照片。训练依赖 onnx、scipy 和 Pillow，部署应用不需要运行此脚本。[COCO 数据与标注](https://cocodataset.org/#download)

~~~shell
python scripts/fit_coco_chair.py annotations/instances_val2017.json .cache/chair-images .cache/chair-study.onnx
~~~

| 椅子评估 | 模型 | 正确框 | 错误框 | 漏框 | 至少正确定位一把椅子的正样本照片 |
| --- | --- | ---: | ---: | ---: | ---: |
| 第一组 80 张 | 原模型 | 28 | 13 | 57 | 19/40 |
| 第一组 80 张 | 微调 | 31 | 14 | 54 | 20/40 |
| 复查组 160 张 | 原模型 | 81 | 23 | 126 | 45/80 |
| 复查组 160 张 | 微调 | 84 | 29 | 123 | 44/80 |

两组累计多找回 6 个标注框，同时多产生 7 个错误框。对检索更直接的指标是有多少张含椅子的照片能至少正确找到一把：两个模型都是 64/120。因此，这次微调权重保留为实验模型，工作台继续使用预训练权重。这里测的是照片定位；新权重未做真实视频的片段级评估。
