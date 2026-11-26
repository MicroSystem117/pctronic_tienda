import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ChevronLeft, ChevronRight, Cpu, ShieldCheck, Zap } from 'lucide-react';
import { resolveMediaUrl, useBanners } from '../../shared/api/client';

export function HeroCarousel() {
  const { data: banners, loading } = useBanners();
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (paused || banners.length < 2) return;
    const id = setInterval(() => setIndex((i) => (i + 1) % banners.length), 6000);
    return () => clearInterval(id);
  }, [paused, banners.length]);

  useEffect(() => {
    if (index >= banners.length) setIndex(0);
  }, [banners.length, index]);

  if (loading) return <section className="hero skeleton skeleton--hero" aria-busy="true" />;
  if (banners.length === 0) return null;

  const go = (delta: number) => setIndex((i) => (i + delta + banners.length) % banners.length);

  return (
    <section
      className="hero"
      aria-roledescription="carrusel"
      aria-label="Promociones destacadas PC TRONIC"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onKeyDown={(e) => {
        if (e.key === 'ArrowLeft') go(-1);
        if (e.key === 'ArrowRight') go(1);
      }}
    >
      {banners.map((b, i) => {
        const bgGradient = `linear-gradient(${b.gradient_angle}deg, ${b.color_start} 0%, ${b.color_end} 100%)`;
        const hasImg = Boolean(b.image_url);
        const buttonBg = b.color_end || '#E62129';

        return (
          <div
            key={b.banner_id}
            className={`hero__slide ${i === index ? 'is-active' : ''} ${hasImg ? 'hero__slide--custom-img' : ''}`}
            style={{ background: bgGradient }}
            aria-hidden={i !== index}
            role="group"
            aria-label={`${i + 1} de ${banners.length}`}
          >
            {hasImg && (
              <img
                src={resolveMediaUrl(b.image_url)}
                alt={b.image_alt || b.title}
                className="hero__img"
                loading={i === 0 ? 'eager' : 'lazy'}
                decoding="async"
              />
            )}
            {!hasImg && <div className="hero__mesh" aria-hidden="true" />}
            <div className="container hero__grid">
              <div className={`hero__content ${hasImg ? 'hero__content--full' : ''}`}>
                {b.badge_text && <p className="hero__eyebrow">{b.badge_text}</p>}
                <h1>
                  {b.title}
                  {b.highlight_text && (
                    <>
                      <br />
                      <span className="accent-cyan">{b.highlight_text}</span>
                    </>
                  )}
                </h1>
                {b.subtitle && <p className="hero__sub">{b.subtitle}</p>}
                <Link
                  to={b.cta_url}
                  className="btn btn--primary btn--pill"
                  style={{ background: buttonBg, borderColor: buttonBg, color: '#ffffff' }}
                  tabIndex={i === index ? 0 : -1}
                >
                  {b.cta_label}
                  <ArrowRight size={16} strokeWidth={2.4} />
                </Link>

                {/* Sellos de confianza de hardware solo cuando es banner tech sin imagen */}
                {!hasImg && (
                  <div className="hero__trust">
                    <span><Cpu size={15} /> Hardware Certificado</span>
                    <span><ShieldCheck size={15} /> Garantía PC TRONIC</span>
                    <span><Zap size={15} /> Stock Real SVA</span>
                  </div>
                )}
              </div>

              {/* Showcase de 4 componentes solo cuando es banner tech sin imagen */}
              {!hasImg && (
                <div className="hero__showcase" aria-hidden="true">
                  <div className="hero__showcase-card">
                    <img src="/media/tech/laptop.svg" alt="" />
                    <img src="/media/tech/monitor.svg" alt="" />
                    <img src="/media/tech/ssd.svg" alt="" />
                    <img src="/media/tech/audio.svg" alt="" />
                  </div>
                </div>
              )}
            </div>
          </div>
        );
      })}

      {banners.length > 1 && (
        <div className="container hero__controls">
          <div className="hero__dots">
            {banners.map((b, i) => (
              <button
                key={b.banner_id}
                type="button"
                className={i === index ? 'is-active' : ''}
                aria-label={`Ir al banner ${i + 1}`}
                onClick={() => setIndex(i)}
              />
            ))}
          </div>
          <div className="hero__arrows">
            <button type="button" onClick={() => go(-1)} aria-label="Banner anterior">
              <ChevronLeft size={18} />
            </button>
            <button type="button" onClick={() => go(1)} aria-label="Banner siguiente">
              <ChevronRight size={18} />
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
