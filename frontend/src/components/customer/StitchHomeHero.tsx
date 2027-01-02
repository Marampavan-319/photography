"use client";
import Image from "next/image";
import { ArrowRight, BadgeCheck, Camera, Star, Truck } from "lucide-react";
import { useEffect, useRef } from "react";
import styles from "./StitchHomeHero.module.css";
const TITLE = "Every picture has a story. Let’s make it last forever.";
const slides = [
  ["album.png", "Signature family photo album"],
  ["frame.png", "Classic wooden family photo frame"],
  ["calendar.png", "Custom wall photo calendar"],
  ["paired-frames.png", "Paired modern black photo frames"],
  ["journal.png", "Gold-embossed Memories journal book and frame"],
] as const;
export function StitchHero() {
  const track = useRef<HTMLDivElement>(null);
  const liveTitle = useRef<HTMLSpanElement>(null);
  const selectFrame = useRef<(index: number) => void>(() => {});
  useEffect(() => {
    const title = liveTitle.current;
    if (!title) return;
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    let timer: ReturnType<typeof setTimeout> | undefined;
    const clear = () => { if (timer !== undefined) clearTimeout(timer); };
    const start = () => {
      clear();
      if (media.matches) { title.textContent = TITLE; return; }
      let index = 0;
      title.textContent = "";
      const step = () => {
        title.textContent = TITLE.slice(0, ++index);
        if (index < TITLE.length) timer = setTimeout(step, 65);
      };
      timer = setTimeout(step, 65);
    };
    start();
    media.addEventListener("change", start);
    return () => { clear(); media.removeEventListener("change", start); };
  }, []);
  useEffect(() => {
    const cards = Array.from(track.current?.querySelectorAll<HTMLButtonElement>("button") ?? []);
    if (!cards.length) return;
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    let base = 0, phase = 0, start = performance.now(), raf = 0;
    const hold = 1400, move = 1000, cycle = hold + move;
    const ease = (t: number) => t < .5 ? 4*t*t*t : 1-Math.pow(-2*t+2,3)/2;
    let cardWidth = cards[0].offsetWidth || 232;
    const render = (p: number) => {
      const width = cardWidth;
      const stepX = width * .56, outerX = width * .94;
      cards.forEach((card, i) => {
        const d = ((i-p)%cards.length+cards.length+cards.length/2)%cards.length-cards.length/2;
        const abs = Math.abs(d), sign = d >= 0 ? 1 : -1;
        let tx=0, tz=0, ry=0, scale=1, opacity=1, z=50;
        if (abs <= 1) {
          tx=d*stepX; tz=-80*abs; ry=-26*d; scale=1-.18*abs; opacity=1-.05*abs; z=Math.round(50-18*abs);
        } else if (abs <= 2) {
          const u=abs-1; tx=sign*(stepX+u*(outerX-stepX)); tz=-80-80*u; ry=-sign*(26+12*u); scale=.82-.18*u; opacity=.95-.12*u; z=Math.round(32-18*u);
        } else {
          const u=(abs-2)/.5; tx=sign*outerX*(1-u); tz=-160-110*u; ry=-sign*(38*(1-u)); scale=.64-.16*u; opacity=.83*(1-u); z=Math.round(14-10*u);
        }
        card.style.transform = "translate3d("+tx.toFixed(2)+"px, 0, "+(tz * width / 320).toFixed(2)+"px) rotateY("+ry.toFixed(2)+"deg) scale("+scale.toFixed(4)+")";
        card.style.opacity=opacity.toFixed(3);
        card.style.zIndex=String(z);
        card.style.filter=abs<.25?"none":"brightness("+(1-Math.min(abs,2)*.06).toFixed(3)+")";
        card.style.pointerEvents=opacity<.08?"none":"auto";
      });
    };
    const tick = (now: number) => {
      const elapsed=Math.max(0,now-start), completed=Math.floor(elapsed/cycle), within=elapsed-completed*cycle;
      const nextPhase=(base+completed+(within<=hold?0:ease((within-hold)/move)))%cards.length;
      if (nextPhase !== phase) { phase=nextPhase; render(phase); }
      raf=window.requestAnimationFrame(tick);
    };
    const restart = () => {
      window.cancelAnimationFrame(raf);
      base=Math.round(phase)%cards.length;
      render(base);
      if (!media.matches) { start=performance.now(); raf=window.requestAnimationFrame(tick); }
    };
    const resize = () => { cardWidth = cards[0].offsetWidth || 232; render(phase); };
    const observer = new ResizeObserver(resize);
    observer.observe(cards[0]);
    selectFrame.current = (i) => { base=i; phase=i; restart(); };
    restart();
    window.addEventListener("resize",resize);
    media.addEventListener("change",restart);
    return () => { observer.disconnect(); window.cancelAnimationFrame(raf); window.removeEventListener("resize",resize); media.removeEventListener("change",restart); };
  }, []);
  return (
    <section className={styles.hero} id="hero" aria-label={TITLE}>
      <svg className={styles["hero-waves"]} viewBox="0 0 1440 600" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id="mpContourFadeTop" x1="0%" y1="0%" x2="100%" y2="8%">
          <stop offset="0%" stopColor="#c6a363" stopOpacity="0.46"></stop>
          <stop offset="30%" stopColor="#d1b17c" stopOpacity="0.38"></stop>
          <stop offset="65%" stopColor="#c6a363" stopOpacity="0.30"></stop>
          <stop offset="100%" stopColor="#c6a363" stopOpacity="0.36"></stop>
        </linearGradient>
        <linearGradient id="mpContourFadeBottom" x1="0%" y1="100%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#c6a363" stopOpacity="0.46"></stop>
          <stop offset="35%" stopColor="#d1b17c" stopOpacity="0.36"></stop>
          <stop offset="72%" stopColor="#c6a363" stopOpacity="0.24"></stop>
          <stop offset="100%" stopColor="#d1b17c" stopOpacity="0.16"></stop>
        </linearGradient>
      </defs>
      <g fill="none" stroke="url(#mpContourFadeTop)" strokeWidth="1.15">
        <path d="M-40,104 C180,174 460,172 780,130 C1040,96 1260,108 1480,154"></path>
        <path d="M-40,119 C185,189 465,185 785,141 C1045,105 1265,117 1480,165"></path>
        <path d="M-40,134 C190,204 470,198 790,152 C1050,114 1270,126 1480,176"></path>
        <path d="M-40,149 C195,219 475,211 795,163 C1055,123 1275,135 1480,187"></path>
        <path d="M-40,164 C200,234 480,224 800,174 C1060,132 1280,144 1480,198"></path>
        <path d="M-40,179 C205,249 485,237 805,185 C1065,141 1285,153 1480,209"></path>
        <path d="M-40,194 C210,264 490,250 810,196 C1070,150 1290,162 1480,220"></path>
      </g>
      <g fill="none" stroke="url(#mpContourFadeBottom)" strokeWidth="1.15">
        <path d="M-40,482 C210,488 460,442 740,404 C1000,368 1240,378 1480,414"></path>
        <path d="M-40,498 C215,502 465,454 745,414 C1005,376 1245,386 1480,424"></path>
        <path d="M-40,514 C220,516 470,466 750,424 C1010,384 1250,394 1480,434"></path>
        <path d="M-40,530 C225,530 475,478 755,434 C1015,392 1255,402 1480,444"></path>
        <path d="M-40,546 C230,544 480,490 760,444 C1020,400 1260,410 1480,454"></path>
        <path d="M-40,562 C235,558 485,502 765,454 C1025,408 1265,418 1480,464"></path>
        <path d="M-40,578 C240,572 490,514 770,464 C1030,416 1270,426 1480,474"></path>
      </g>
    </svg>
      <Image className={styles["hero-corner"]+" "+styles["hero-corner-tl"]} src="/mindful-hero/corner.png" width={464} height={327} alt="" aria-hidden="true" priority unoptimized />
      <Image className={styles["hero-corner"]+" "+styles["hero-corner-br"]} src="/mindful-hero/corner.png" width={464} height={327} alt="" aria-hidden="true" unoptimized />
      <div className={styles["hero-inner"]}>
        <div className={styles["hero-copy"]}>
          <span className={styles["hero-rule"]+" "+styles["hero-rule-top"]} aria-hidden="true" />
          <h1 className={styles["hero-title"]} aria-label={TITLE}>
            <span className={styles["hero-title-sizer"]} aria-hidden="true">{TITLE}</span>
            <span className={styles["hero-title-live"]} ref={liveTitle} aria-hidden="true">{TITLE}</span>
          </h1>
          <span className={styles["hero-rule"]+" "+styles["hero-rule-bottom"]} aria-hidden="true" />
          <div className={styles["hero-cta"]}>
            <a className={styles.g} href="#individual-products">Individual Products <ArrowRight size={16} aria-hidden="true" /></a>
            <a className={styles.o} href="#combo-collection">Combo Collection</a>
          </div>
        </div>
        <div className={styles["hero-coverflow"]} role="region" aria-roledescription="carousel" aria-label="Featured photo keepsakes">
          <div className={styles["coverflow-track"]} ref={track}>
            {slides.map(([file, alt], i) => (
              <button type="button" key={file} className={styles["coverflow-card"]} aria-label={alt} onClick={() => selectFrame.current(i)}>
                <span className={styles["coverflow-frame"]}>
                  <Image src={"/mindful-hero/"+file} alt="" fill unoptimized sizes="(max-width:760px) 40vw, 25vw" style={{objectFit:"contain", padding:"0.375rem"}} />
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
export function StitchHighlights() {
  return (
    <section className={styles["achievements-band"]} aria-label="Studio Highlights">
      <div className={styles["stats-grid"]}>
        <article className={styles["stat-card"]}>
          <div className={styles["stat-badge"]}><Camera size={20} aria-hidden="true" /></div>
          <div className={styles["stat-highlight"]}><span className={styles["stat-num"]}>15+</span></div>
          <h2>Years of Craft</h2><p>Over a decade of trusted printing, one memory at a time.</p>
        </article>
        <article className={styles["stat-card"]}>
          <div className={styles["stat-badge"]}><BadgeCheck size={20} aria-hidden="true" /></div>
          <div className={styles["stat-highlight"]}><Star size={28} color="#641B35" fill="#641B35" aria-hidden="true" /></div>
          <h2>Trusted Quality</h2><p>An award-winning title held for over a decade.</p>
        </article>
        <article className={styles["stat-card"]}>
          <div className={styles["stat-badge"]}><Truck size={20} aria-hidden="true" /></div>
          <div className={styles["stat-highlight"]}><span className={styles["stat-num"]}>24–72h</span></div>
          <h2>Rapid Processing</h2><p>Quality prints, ready within 24–72 hours.</p>
        </article>
      </div>
    </section>
  );
}