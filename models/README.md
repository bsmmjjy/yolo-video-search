# YOLOv8n 检测权重

这里使用 Ultralytics YOLOv8n COCO 检测器的第三方 ONNX 导出，以 OpenCV DNN 的 CPU 后端执行推理。输入为 640 × 640 RGB，输出保留 COCO 类别 person、car。

[原模型与许可](https://github.com/ultralytics/ultralytics) · [ONNX 导出快照](https://huggingface.co/salim4n/yolov8n-detect-onnx/tree/98100409491fa67f62a2e780a4efe485b86dfd0b)。

文件 yolov8n.onnx 的 SHA-256 为 162ec5e9d2886fc411e4b81811c731e81a72c8f85571de1e0ab040833d92d4f2。推理不需要联网。

