// Konfigurasi Tailwind: warna, font, dan animasi.
if (window.tailwind) {
  tailwind.config = {
    theme: {
      extend: {
        fontFamily: { sans: ['"Plus Jakarta Sans"', "system-ui", "sans-serif"] },
        keyframes: {
          naik: { from: { opacity: 0, transform: "translateY(24px)" }, to: { opacity: 1, transform: "none" } },
          muncul: { from: { opacity: 0, transform: "scale(.94)" }, to: { opacity: 1, transform: "none" } },
          pudar: { from: { opacity: 0 }, to: { opacity: 1 } },
          melaju: { from: { transform: "translateX(-25vw)" }, to: { transform: "translateX(110vw)" } },
          melayang: { "0%,100%": { transform: "translateY(0)" }, "50%": { transform: "translateY(-14px)" } },
          jalan: { to: { backgroundPosition: "-80px 0" } },
        },
        animation: {
          naik: "naik .6s ease-out both",
          muncul: "muncul .3s ease-out both",
          pudar: "pudar .2s ease-out both",
          melaju: "melaju 11s linear infinite",
          melayang: "melayang 5s ease-in-out infinite",
          jalan: "jalan 1s linear infinite",
        },
      },
    },
  };
}
