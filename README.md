# 基于 YOLO 的视频素材物体索引与片段检索系统

为剪辑者从多条 MP4 中找出包含行人或汽车的片段。离线运行 YOLOv8n，在 SQLite 保存类别、时间段和带框代表帧。界面支持中文查询、精确区间预览和查看原片上下文。自带模型与 6 段 KITTI 公共研究素材。

## 启动

已在 Windows、Python 3.12、CPU 环境验证。从仓库根目录运行：

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python -m pip install -r requirements.txt
.\.venv\Scripts\python -m streamlit run app.py
```

浏览器打开终端显示的本地网址。在“素材库”点“载入 KITTI 示例”，再点“建立或更新索引”。进入“搜索片段”，输入“行人”或“汽车”，选择结果播放。也可以批量上传本地 MP4。相同内容只入库一次，同名但内容不同的视频用独立编号区分。索引、上传文件及预览缓存保存在 .local/，不提交到 Git。切换采样参数后再次点击索引即可重建。

## 实现

| 模块 | 职责 |
| --- | --- |
| scripts/prepare_kitti.py、evaluate.py | 获取和转换样例、生成真实时间段、分别运行开发集与留出评测 |
| detector.py | OpenCV 解码、按时间采样、YOLOv8n ONNX 推理、同类非极大值抑制、代表帧绘制 |
| indexer.py | 合并同类命中、容忍可配置的连续漏检、记录最高置信度代表帧 |
| app.py、preview.py | 查询、结果卡片、精确剪出命中段供预览，原片播放器定位到起点所在整秒 |
| storage.py | 素材编号、去重、SQLite 检索、事务重建，分析失败后保留上次成功的索引 |

前端可继续使用 `connect(home)`、`ingest(db, home, name, stream)`、`build(db, video_id, detector, hz, misses)` 和 `search(db, label)`。检索类别传入 `person` 或 `car`，结果中的 `start`、`end`、`peak` 单位均为秒，`thumb` 为 JPEG 字节。旧索引首次打开时显示“待更新”，点击现有的索引按钮即可重建。

采样点沿用整帧 YOLOv8n 检测。一个候选片段只有一个采样点命中时，最高置信度达到 0.50 才进入检索结果；同类在两个及以上采样点出现时，沿用模型的 0.25 阈值。数据库索引逐采样点合并时间段，每个候选片段保留一张代表帧。新旧规则对比和局限见[实验记录](docs/实验记录.md)。

系统按类别索引，不追踪具体行人的身份。置信度阈值为 0.25。所有区间从原视频开头计秒，含起点、不含终点。数据库只保存合并后的片段与代表帧，不永久存储所有采样帧。上传和首次索引在本机执行，长视频需要更多处理时间和内存。

## 验证与复现

在已安装依赖的虚拟环境中运行：

```powershell
python -m unittest discover -s tests -v
python evaluate.py
```

评测输出见 [实验记录](docs/实验记录.md) 与 [全部指标](docs/metrics.csv)。[五人任务分配书](docs/YOLO视频素材检索系统五人任务分配书.docx)列出模块负责人、交接与答辩流程。文档中的四周安排为课程协作建议。

随库样例可直接使用。要从官方原始数据重新生成，可运行 `python scripts/prepare_kitti.py`。脚本利用 ZIP 范围请求下载所需图像帧，核对 CRC，再编码为 MP4，并据原始标注生成 truth.csv。

## 来源与许可

[模型来源与校验值](models/README.md) · [KITTI 数据来源、署名及许可](demo/ATTRIBUTION.md)。仓库代码按 [GNU AGPL v3](LICENSE) 提供。KITTI 衍生素材与标注遵循 CC BY-NC-SA 3.0。项目未对 YOLO 权重进行训练或微调。

