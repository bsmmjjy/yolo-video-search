"""全局深色剪辑暗房（Dark Cinema Studio）样式注入模块。"""
import streamlit as st

_GLOBAL_CSS = """<style>
:root {
  --cp-bg: #070B14;
  --cp-surface: rgba(15, 23, 42, 0.82);
  --cp-surface-solid: #0F172A;
  --cp-border: rgba(148, 163, 184, 0.18);
  --cp-cyan: #38BDF8;
  --cp-indigo: #818CF8;
  --cp-green: #34D399;
  --cp-amber: #F59E0B;
  --cp-rose: #FB7185;
  --cp-text: #F1F5F9;
  --cp-muted: #94A3B8;
}

.stApp {
  background:
    radial-gradient(960px 420px at 12% -6%, rgba(56, 189, 248, 0.10), transparent 60%),
    radial-gradient(880px 400px at 88% -8%, rgba(129, 140, 248, 0.10), transparent 60%),
    #070B14;
  color: var(--cp-text);
}

.block-container {
  padding-top: 1.35rem !important;
  padding-bottom: 2.5rem !important;
  max-width: 1460px;
}

/* 隐藏右上角 Deploy 按钮，呈现纯净产品工作台质感 */
header[data-testid="stHeader"] {
  background: rgba(7, 11, 20, 0.65);
  backdrop-filter: blur(8px);
}
.stAppDeployButton {
  display: none !important;
}

/* 美化指定 key 的 Streamlit 原生带边框容器作为暗房毛玻璃卡片 */
[class*="st-key-panel_"],
[class*="st-key-clip_card_"],
[class*="st-key-media_card_"],
.st-key-active_clip_card {
  background: rgba(15, 23, 42, 0.74) !important;
  border: 1px solid rgba(148, 163, 184, 0.18) !important;
  border-radius: 14px !important;
  padding: 0.85rem 1rem !important;
  transition: border-color 0.18s ease, box-shadow 0.18s ease !important;
}

.st-key-active_clip_card {
  background: linear-gradient(135deg, rgba(56, 189, 248, 0.14), rgba(15, 23, 42, 0.94)) !important;
  border: 1.5px solid rgba(56, 189, 248, 0.78) !important;
  box-shadow: 0 0 0 1px rgba(56, 189, 248, 0.42), 0 10px 26px rgba(56, 189, 248, 0.18) !important;
}

/* 顶部工作台 Hero 栏 */
.studio-hero {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  padding: 1.05rem 1.4rem;
  margin-bottom: 0.9rem;
  border-radius: 16px;
  background: linear-gradient(135deg, rgba(15, 23, 42, 0.92), rgba(15, 23, 42, 0.72));
  border: 1px solid rgba(148, 163, 184, 0.18);
  backdrop-filter: blur(12px);
  box-shadow: 0 12px 32px rgba(2, 6, 23, 0.48), inset 0 1px 0 rgba(255, 255, 255, 0.05);
}

.studio-brand {
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
}

.studio-title-row {
  display: flex;
  align-items: center;
  gap: 0.65rem;
}

.studio-logo-mark {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 34px;
  height: 34px;
  border-radius: 10px;
  background: linear-gradient(135deg, #38BDF8, #818CF8);
  color: #06101F;
  font-weight: 800;
  font-size: 1rem;
  box-shadow: 0 0 18px rgba(56, 189, 248, 0.35);
}

.studio-title {
  font-size: 1.45rem;
  font-weight: 800;
  letter-spacing: -0.02em;
  background: linear-gradient(95deg, #F8FAFC 10%, #38BDF8 58%, #A5B4FC 100%);
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
  margin: 0;
  line-height: 1.2;
}

.studio-subtitle {
  font-size: 0.85rem;
  color: #94A3B8;
  margin: 0;
}

.studio-pills {
  display: flex;
  flex-wrap: wrap;
  gap: 0.55rem;
  align-items: center;
}

.status-pill {
  display: inline-flex;
  align-items: center;
  gap: 0.42rem;
  padding: 0.38rem 0.78rem;
  border-radius: 999px;
  background: rgba(15, 23, 42, 0.9);
  border: 1px solid rgba(148, 163, 184, 0.22);
  font-size: 0.80rem;
  color: #E2E8F0;
}

.status-pill strong {
  font-family: 'JetBrains Mono', 'Cascadia Code', Consolas, monospace;
  color: #38BDF8;
  font-weight: 700;
}

/* 等宽时间码与通用徽章 */
.mono-tc {
  font-family: 'JetBrains Mono', 'Cascadia Code', Consolas, monospace;
  font-size: 0.80rem;
  padding: 0.16rem 0.48rem;
  border-radius: 6px;
  background: rgba(2, 6, 23, 0.72);
  border: 1px solid rgba(148, 163, 184, 0.22);
  color: #E2E8F0;
  letter-spacing: 0.02em;
}

.badge {
  display: inline-flex;
  align-items: center;
  gap: 0.28rem;
  padding: 0.16rem 0.55rem;
  border-radius: 999px;
  font-size: 0.75rem;
  font-weight: 600;
  line-height: 1.35;
  white-space: nowrap;
}

.badge-person {
  background: rgba(16, 185, 129, 0.16);
  border: 1px solid rgba(52, 211, 153, 0.42);
  color: #6EE7B7;
}

.badge-car {
  background: rgba(56, 189, 248, 0.16);
  border: 1px solid rgba(56, 189, 248, 0.42);
  color: #7DD3FC;
}

.badge-short {
  background: rgba(245, 158, 11, 0.16);
  border: 1px solid rgba(245, 158, 11, 0.45);
  color: #FCD34D;
}

.badge-indexed {
  background: rgba(16, 185, 129, 0.16);
  border: 1px solid rgba(52, 211, 153, 0.4);
  color: #6EE7B7;
}

.badge-pending {
  background: rgba(56, 189, 248, 0.15);
  border: 1px solid rgba(56, 189, 248, 0.38);
  color: #7DD3FC;
}

.badge-update {
  background: rgba(245, 158, 11, 0.16);
  border: 1px solid rgba(245, 158, 11, 0.42);
  color: #FCD34D;
}

.badge-failed {
  background: rgba(251, 113, 133, 0.16);
  border: 1px solid rgba(251, 113, 133, 0.45);
  color: #FDA4AF;
}

/* KPI 统计卡 */
.kpi-grid {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 0.75rem;
  margin-bottom: 1rem;
}

@media (max-width: 1024px) {
  .kpi-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

.kpi-card {
  position: relative;
  overflow: hidden;
  padding: 0.9rem 1rem;
  border-radius: 14px;
  background: rgba(15, 23, 42, 0.78);
  border: 1px solid rgba(148, 163, 184, 0.16);
}

.kpi-card::before {
  content: "";
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: 2px;
  background: linear-gradient(90deg, rgba(56, 189, 248, 0.85), rgba(129, 140, 248, 0.85));
}

.kpi-label {
  font-size: 0.78rem;
  color: #94A3B8;
  margin-bottom: 0.32rem;
}

.kpi-value {
  font-family: 'JetBrains Mono', 'Cascadia Code', Consolas, monospace;
  font-size: 1.48rem;
  font-weight: 700;
  color: #F8FAFC;
  line-height: 1.15;
}

.kpi-sub {
  margin-top: 0.28rem;
  font-size: 0.74rem;
  color: #64748B;
}

/* 面板与监视器 */
.studio-panel {
  padding: 1rem 1.15rem;
  border-radius: 14px;
  background: rgba(15, 23, 42, 0.72);
  border: 1px solid rgba(148, 163, 184, 0.16);
  margin-bottom: 0.85rem;
}

.monitor-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.6rem;
  padding: 0.7rem 0.95rem;
  margin-bottom: 0.6rem;
  border-radius: 12px;
  background: rgba(15, 23, 42, 0.9);
  border: 1px solid rgba(56, 189, 248, 0.25);
}

.monitor-title {
  font-weight: 700;
  color: #F8FAFC;
  font-size: 0.95rem;
}

.monitor-sub {
  font-family: 'JetBrains Mono', 'Cascadia Code', Consolas, monospace;
  font-size: 0.78rem;
  color: #94A3B8;
}

/* 元信息 4 格卡片 */
.meta-grid {
  display: grid;
  grid-template-columns: 1.48fr 0.84fr 0.88fr 0.90fr;
  gap: 0.6rem;
  margin: 0.65rem 0 0.85rem 0;
}

@media (max-width: 900px) {
  .meta-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

.meta-cell {
  padding: 0.65rem 0.78rem;
  border-radius: 10px;
  background: rgba(15, 23, 42, 0.75);
  border: 1px solid rgba(148, 163, 184, 0.14);
}

.meta-cell-label {
  font-size: 0.72rem;
  color: #94A3B8;
  margin-bottom: 0.22rem;
  white-space: nowrap;
}

.meta-cell-val {
  font-family: 'JetBrains Mono', 'Cascadia Code', Consolas, monospace;
  font-size: 0.88rem;
  font-weight: 700;
  color: #F1F5F9;
  white-space: nowrap;
}

.conf-track {
  width: 100%;
  height: 5px;
  border-radius: 999px;
  background: rgba(148, 163, 184, 0.18);
  margin-top: 0.35rem;
  overflow: hidden;
}

.conf-fill {
  height: 100%;
  border-radius: 999px;
  background: linear-gradient(90deg, #38BDF8, #34D399);
}

/* 结果列表卡片 */
.clip-card {
  padding: 0.65rem 0.75rem;
  border-radius: 12px;
  background: rgba(15, 23, 42, 0.65);
  border: 1px solid rgba(148, 163, 184, 0.15);
  margin-bottom: 0.55rem;
  transition: border-color 0.18s ease, box-shadow 0.18s ease;
}

.clip-card-active {
  padding: 0.65rem 0.75rem;
  border-radius: 12px;
  background: linear-gradient(135deg, rgba(56, 189, 248, 0.12), rgba(15, 23, 42, 0.92));
  border: 1px solid rgba(56, 189, 248, 0.62);
  box-shadow: 0 0 0 1px rgba(56, 189, 248, 0.35), 0 8px 24px rgba(56, 189, 248, 0.14);
  margin-bottom: 0.55rem;
}

.clip-title {
  font-weight: 600;
  font-size: 0.88rem;
  color: #F8FAFC;
  margin-bottom: 0.3rem;
  word-break: break-all;
}

.clip-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.38rem;
  margin-bottom: 0.3rem;
}

.clip-meta-line {
  font-size: 0.76rem;
  color: #94A3B8;
}

/* 素材库卡片 */
.media-card {
  padding: 0.85rem;
  border-radius: 14px;
  background: rgba(15, 23, 42, 0.76);
  border: 1px solid rgba(148, 163, 184, 0.17);
  margin-bottom: 0.5rem;
}

.media-placeholder {
  width: 100%;
  aspect-ratio: 16 / 9;
  border-radius: 10px;
  background: radial-gradient(circle at 50% 35%, rgba(56, 189, 248, 0.14), rgba(2, 6, 23, 0.95));
  border: 1px dashed rgba(148, 163, 184, 0.28);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 0.35rem;
  color: #94A3B8;
  font-size: 0.82rem;
  margin-bottom: 0.55rem;
}

/* 空状态引导卡片 */
.empty-hero {
  padding: 2.2rem 1.8rem;
  border-radius: 18px;
  text-align: center;
  background: radial-gradient(600px 260px at 50% 0%, rgba(56, 189, 248, 0.12), rgba(15, 23, 42, 0.75));
  border: 1px solid rgba(148, 163, 184, 0.2);
  margin: 1rem 0 1.2rem 0;
}

.empty-hero h3 {
  color: #F8FAFC;
  margin: 0 0 0.5rem 0;
  font-size: 1.25rem;
}

.empty-hero p {
  color: #94A3B8;
  margin: 0 auto;
  max-width: 560px;
  font-size: 0.92rem;
  line-height: 1.6;
}

/* 时间轴容器 */
.timeline-box {
  padding: 0.75rem 0.9rem 0.65rem 0.9rem;
  border-radius: 12px;
  background: rgba(8, 13, 25, 0.92);
  border: 1px solid rgba(148, 163, 184, 0.18);
  margin-top: 0.45rem;
}

.timeline-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 0.35rem;
  font-size: 0.78rem;
  color: #CBD5E1;
}

.timeline-legend {
  display: flex;
  flex-wrap: wrap;
  gap: 0.85rem;
  margin-top: 0.35rem;
  font-size: 0.73rem;
  color: #94A3B8;
}

.legend-dot {
  display: inline-block;
  width: 9px;
  height: 9px;
  border-radius: 999px;
  margin-right: 0.3rem;
  vertical-align: middle;
}

/* 美化原生按钮与播放器 */
div.stButton > button,
div.stDownloadButton > button {
  border-radius: 10px !important;
  font-weight: 600 !important;
  transition: all 0.16s ease !important;
}

div.stButton > button[kind="primary"] {
  background: linear-gradient(135deg, #0EA5E9, #6366F1) !important;
  border: 1px solid rgba(125, 211, 252, 0.45) !important;
  color: #FFFFFF !important;
  box-shadow: 0 4px 16px rgba(14, 165, 233, 0.28) !important;
}

div.stButton > button[kind="primary"]:hover {
  box-shadow: 0 6px 22px rgba(56, 189, 248, 0.42) !important;
  transform: translateY(-1px);
}

div.stButton > button[kind="secondary"],
div.stDownloadButton > button {
  background: rgba(15, 23, 42, 0.86) !important;
  border: 1px solid rgba(148, 163, 184, 0.25) !important;
  color: #E2E8F0 !important;
}

div.stButton > button[kind="secondary"]:hover,
div.stDownloadButton > button:hover {
  border-color: rgba(56, 189, 248, 0.55) !important;
  color: #FFFFFF !important;
}

[data-testid="stVideo"] video {
  border-radius: 12px;
  border: 1px solid rgba(148, 163, 184, 0.22);
  background: #020617;
}

[data-testid="stFileUploaderDropzone"] {
  background: rgba(15, 23, 42, 0.55) !important;
  border: 1px dashed rgba(56, 189, 248, 0.35) !important;
  border-radius: 12px !important;
}
</style>"""


def inject_global_styles() -> None:
    """向 Streamlit 页面注入 Dark Cinema Studio 全局样式。"""
    st.markdown(_GLOBAL_CSS, unsafe_allow_html=True)
