import { useCallback, useState } from "react";
import { MediaIcon } from "./icons.js";

type PreviewProps = { src: string; alt: string };

export function MediaImagePreview(props: PreviewProps) {
  // A new source must not inherit the previous image's loaded or failed state.
  return <Preview key={props.src} {...props} />;
}

function Preview({ src, alt }: PreviewProps) {
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const attachImage = useCallback((image: HTMLImageElement | null) => {
    if (image?.complete && image.naturalWidth > 0) setState("ready");
  }, []);

  return <span className="media-image-preview" data-state={state}>
    {state !== "ready" ? <span className="media-image-placeholder" aria-hidden={state !== "error" || undefined}>
      <MediaIcon name="image" />
      {state === "error" ? <span>{alt ? `${alt}：图片加载失败` : "图片加载失败"}</span> : null}
    </span> : null}
    {state !== "error" ? <img
      ref={attachImage}
      loading="lazy"
      decoding="async"
      src={src}
      alt={alt}
      draggable={false}
      onLoad={() => setState("ready")}
      onError={() => setState("error")}
    /> : null}
  </span>;
}
