import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";
import { CubeScene, type CubeSceneApi } from "../three/CubeScene";
import type { Color, CubeState, Order, Turn } from "../domain/cube/types";

export interface CubeViewportHandle {
  animateTurn(turn: Turn, durationMs?: number): Promise<void>;
  rebuild(state: CubeState, resetView?: boolean): void;
  resetView(): void;
}

interface CubeViewportProps {
  order: Order;
  facelets: Color[];
  editMode: boolean;
  onStickerClick(index: number): void;
}

export const CubeViewport = forwardRef<CubeViewportHandle, CubeViewportProps>(
  function CubeViewport(
    { order, facelets, editMode, onStickerClick },
    ref,
  ) {
    const containerRef = useRef<HTMLDivElement>(null);
    const sceneRef = useRef<CubeSceneApi | null>(null);
    const clickRef = useRef(onStickerClick);
    const [error, setError] = useState<string | null>(null);
    clickRef.current = onStickerClick;

    useEffect(() => {
      const container = containerRef.current;
      if (!container) return;
      try {
        const scene = new CubeScene(container, {
          initialState: { order, facelets },
          onStickerClick: (index) => clickRef.current(index),
        });
        sceneRef.current = scene;
        scene.setEditMode(editMode);
        return () => {
          scene.dispose();
          sceneRef.current = null;
        };
      } catch (reason) {
        setError(
          reason instanceof Error
            ? reason.message
            : "当前浏览器无法初始化 3D 渲染",
        );
      }
      // The scene is intentionally created once; later state is applied below.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    useEffect(() => {
      sceneRef.current?.setState({ order, facelets });
    }, [order, facelets]);

    useEffect(() => {
      sceneRef.current?.setEditMode(editMode);
    }, [editMode]);

    useImperativeHandle(
      ref,
      () => ({
        async animateTurn(turn, durationMs) {
          if (!sceneRef.current) throw new Error("3D 场景尚未初始化");
          await sceneRef.current.animateTurn(turn, durationMs);
        },
        rebuild(state, resetView) {
          sceneRef.current?.rebuild(state, resetView);
        },
        resetView() {
          sceneRef.current?.resetView();
        },
      }),
      [],
    );

    return (
      <div className="cube-canvas-wrap">
        <div ref={containerRef} className="cube-canvas" />
        {error && (
          <div className="webgl-error" role="alert">
            <strong>3D 渲染不可用</strong>
            <span>{error}</span>
            <span>请确认浏览器已启用 WebGL / 硬件加速。</span>
          </div>
        )}
      </div>
    );
  },
);
