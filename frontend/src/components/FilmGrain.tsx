/**
 * 胶片颗粒噪点与暗角叠加层（替代旧极光/透视网背景）。
 */
interface FilmGrainProps {
  scanning?: boolean;
}

export function FilmGrain({ scanning = false }: FilmGrainProps) {
  return (
    <>
      {scanning && <div className="film-scan-bar" aria-hidden="true" />}
      <div className="film-grain-layer" aria-hidden="true">
        <div className="film-grain-texture" />
        <div className="film-vignette" />
      </div>
    </>
  );
}
