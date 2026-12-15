import { useEffect, useRef, useState } from 'react';

export function DeferredMiniCube({ size }) {
  const containerRef = useRef(null);
  const [MiniCubeComponent, setMiniCubeComponent] = useState(null);

  useEffect(() => {
    let active = true;
    const loadPreview = () => {
      import('./MiniCube')
        .then(module => {
          if (active) setMiniCubeComponent(() => module.MiniCube);
        })
        .catch(error => {
          if (active) {
            console.error('Unable to load the 3D cube preview:', error);
          }
        });
    };

    if (typeof window === 'undefined' || !('IntersectionObserver' in window)) {
      loadPreview();
      return () => {
        active = false;
      };
    }

    const node = containerRef.current;
    if (!node) {
      return () => {
        active = false;
      };
    }

    const observer = new IntersectionObserver(
      entries => {
        if (entries.some(entry => entry.isIntersecting)) {
          observer.disconnect();
          loadPreview();
        }
      },
      { rootMargin: '160px' }
    );
    observer.observe(node);
    return () => {
      active = false;
      observer.disconnect();
    };
  }, []);

  if (MiniCubeComponent) return <MiniCubeComponent size={size} />;

  return (
    <div ref={containerRef} className="mini-cube-container" aria-hidden="true">
      <div className="mini-cube-placeholder" />
    </div>
  );
}
