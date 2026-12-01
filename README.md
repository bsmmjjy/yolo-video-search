# 基于 YOLO 的视频素材物体索引与片段检索系统

从多条视频里按物体、同框组合或素材主题定位片段。YOLOv8n 在本地识别 34 类物体，工作台根据 SQLite 索引列出有结果的词条、片段数量和带框预览。仓库自带模型与 6 段 KITTI 示例，扩展素材可以从 DAVIS 2017 导入。

## 启动 React 工作台

从仓库根目录运行以下命令。构建前端需要 Node.js 和 npm，后端已在 Windows 和 Python 3.12 上验证。

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python -m pip install -r requirements.txt
npm.cmd --prefix frontend ci
npm.cmd --prefix frontend run build
.\.venv\Scripts\python web_server.py
```

打开 [本地工作台](http://127.0.0.1:8000)，在“素材库与索引”选择 MP4 后点击“加入素材库”，或点击“载入 KITTI 示例”。点击“建立 / 更新索引”可查看实时进度。进入“检索工作台”，在关键词框输入“狗”“自行车”或“行人和汽车同时出现”。点击结果即可播放带目标框的片段，也可以切换到带框的原片上下文或导出干净 MP4。[类别、播放接口、真实视频测试与训练结果](docs/多物体检索与播放标注.md)

### 扩充素材与检索词

在检索工作台打开“浏览词库（全部素材）”，即可按物体、大类、同框组合和素材主题选词。也可以直接输入“单车”“狗狗和人同框”或“漂移”。同框检索要求两个目标在同一采样帧中被检出。冲浪、马术等主题由导入脚本按原始视频编目，结果展示这些素材中的目标命中段。不同词条的命中时间可能重叠。

从 [DAVIS 2017 官方数据页](https://davischallenge.org/davis2017/code.html) 获取 [480p 训练及验证集](https://data.vision.ee.ethz.ch/csergi/share/davis/DAVIS-2017-trainval-480p.zip)，解压到 `.cache/davis` 后，运行以下命令导入 49 条动物、交通、体育与舞蹈素材并建立索引。命令的路径参数指向包含 `JPEGImages` 的目录。视频和索引保存在本机的 `.local/`。

```powershell
.\.venv\Scripts\python scripts/import_davis.py .cache/davis/DAVIS --extended
```

课程演示可上传 [Blender 原创合辑](demo/blender/studio-reel.mp4)，建索引后依次检索“瓶子”“椅子”“自行车”。三类物体各占三秒。[可编辑场景、检索结果和真实照片微调对照](demo/blender/README.md)

前端开发时可另开终端运行 `npm.cmd --prefix frontend run dev`，Vite 会将 API 请求转给 8000 端口。原 Streamlit 界面仍可用 `.\.venv\Scripts\python -m streamlit run app.py` 启动。两种界面默认共用仓库下的 `.local/` 素材库。

## 实现

| 模块 | 职责 |
| --- | --- |
| scripts/prepare_kitti.py、evaluate.py | 获取和转换样例、生成真实时间段、分别运行开发集与留出评测 |
| detector.py | OpenCV 解码、按时间采样、YOLOv8n ONNX 推理、同类非极大值抑制、代表帧绘制 |
| indexer.py | 合并同类命中、容忍可配置的连续漏检、记录最高置信度代表帧 |
| app.py、preview.py | 查询、结果卡片、精确剪出命中段供预览，原片播放器定位到起点所在整秒 |
| storage.py | 素材编号、去重、SQLite 检索、事务重建，分析失败后保留上次成功的索引 |

前端可继续使用 `connect(home)`、`ingest(db, home, name, stream)`、`build(db, video_id, detector, hz, misses)` 和 `search(db, label)`。检索类别传入 `person` 或 `car`，结果中的 `start`、`end`、`peak` 单位均为秒，`thumb` 为 JPEG 字节。旧索引首次打开时显示“待更新”，点击现有的索引按钮即可重建。

采样频率控制常规 YOLO 检测。后端逐帧比较低分辨率画面，遇到明显切镜时立即补采，在约 0.2 秒后再取一帧。对于切镜分隔且不超过 2 秒的镜头，至少一半采样点要支持该类别；若只有一次命中，则置信度须达到 0.65。较长的镜头沿用时间段合并与单点 0.50 阈值。结果仍按物体类别合并，前端调用方式与字段见上文。[短镜头实验与复现](docs/短镜头评测.md) · [原固定采样实验](docs/实验记录.md)

系统按类别索引，不追踪具体行人的身份。置信度阈值为 0.25。所有区间从原视频开头计秒，含起点、不含终点。数据库只保存合并后的片段与代表帧，不永久存储所有采样帧。上传和首次索引在本机执行，长视频需要更多处理时间和内存。

工作台默认的 2 Hz、容忍一次漏检配置，使用相邻采样的中点估计行人的出现和消失时刻。旧库中使用该配置的视频会显示“待更新”，可通过现有按钮重建。[前后端联调与新视频验证](docs/工作台联调与时间边界.md)

连续街景可以按素材启用选择性行人补采。在 24 条独立街景视频上，相比上轮复核，内部短段时间命中由 3/28 增至 7/28，内部误报从 8 段增至 9 段，平均建库时间从 28.06 秒降至 18.90 秒。4 个新增时间命中中有 2 段同时定位到标注行人。复核结果可在现有工作台直接检索。[14 个旧漏段、独立验证及启用命令](docs/选择性补采验证.md)

## 验证与复现

对宽幅街景，后端可通过 `build(db, video_id, detector, hz, misses, street_layout=True)` 在整帧上下的填充区放入两块放大的街景区域，一次运行 YOLO 完成该帧检测。该选项在原始 KITTI 街景找回一个短段，独立测试未观察到召回提升，默认继续使用原采样方式。[三个漏检的截图、逐视频结果与复现步骤](docs/连续街景评测.md)

用于前视道路视频的小行人检测可通过后端调用 `build(db, video_id, RoadsideDetector(), hz, misses)` 启用，检测器从 `detector` 导入。此模式在一张输入中保留整帧并放大道路附近的三个局部。它在部分 KITTI 素材上增加了误报，通用素材默认继续使用 `Detector()`。[27 段漏检归因及新视频验证](docs/短时行人复查.md)

在已安装依赖的虚拟环境中运行：

```powershell
python -m unittest discover -s tests -v
python evaluate.py
```

评测输出见 [实验记录](docs/实验记录.md) 与 [全部指标](docs/metrics.csv)。[五人任务分配书](docs/YOLO视频素材检索系统五人任务分配书.docx)列出模块负责人、交接与答辩流程。文档中的四周安排为课程协作建议。

随库样例可直接使用。要从官方原始数据重新生成，可运行 `python scripts/prepare_kitti.py`。脚本利用 ZIP 范围请求下载所需图像帧，核对 CRC，再编码为 MP4，并据原始标注生成 truth.csv。

## 来源与许可

[模型来源与校验值](models/README.md) · [KITTI 数据来源、署名及许可](demo/ATTRIBUTION.md)。仓库代码按 [GNU AGPL v3](LICENSE) 提供。KITTI 衍生素材与标注遵循 CC BY-NC-SA 3.0。项目未对 YOLO 权重进行训练或微调。

