import React from 'react';
import { useTheme } from '../context/ThemeContext';

/**
 * Shared full-bleed Day Twilight ↔ Starry Night pavilion backdrop.
 * Uses the exact same pixel-aligned hero artwork as Home.jsx so toggling
 * dark mode smoothly turns the scene to night with warm interior lights.
 */
const FrostBackdrop = ({ subtle = false }) => {
  const { isDark } = useTheme();

  return (
    <div className="fixed inset-0 -z-10 overflow-hidden pointer-events-none select-none">
      {/* Day Twilight Scene */}
      <div
        className={`absolute inset-0 bg-cover bg-center bg-no-repeat transition-transform duration-700 ${
          subtle ? 'scale-105 blur-[10px]' : ''
        }`}
        style={{ backgroundImage: "url('/pulse-hero.jpg')" }}
      />
      {/* Night Starry Scene (pixel-aligned cross-fade) */}
      <div
        className={`absolute inset-0 bg-cover bg-center bg-no-repeat transition-all duration-700 ease-in-out ${
          subtle ? 'scale-105 blur-[10px]' : ''
        } ${isDark ? 'opacity-100' : 'opacity-0'}`}
        style={{ backgroundImage: "url('/pulse-hero-night.jpg')" }}
      />

      {/* Day Atmospheric Tint */}
      <div
        className={`absolute inset-0 transition-opacity duration-700 ${
          isDark ? 'opacity-0' : 'opacity-100'
        }`}
        style={{
          background: subtle
            ? 'linear-gradient(145deg, rgba(223, 229, 245, 0.72) 0%, rgba(196, 206, 235, 0.54) 50%, rgba(223, 229, 245, 0.78) 100%)'
            : 'linear-gradient(125deg, rgba(102, 118, 170, 0.58) 0%, rgba(124, 134, 180, 0.30) 50%, rgba(44, 46, 78, 0.28) 100%)',
        }}
      />

      {/* Night Atmospheric Tint (preserves starry sky & warm house glow) */}
      <div
        className={`absolute inset-0 transition-opacity duration-700 ${
          isDark ? 'opacity-100' : 'opacity-0'
        }`}
        style={{
          background: subtle
            ? 'linear-gradient(145deg, rgba(7, 12, 26, 0.72) 0%, rgba(10, 18, 38, 0.56) 50%, rgba(7, 11, 22, 0.76) 100%)'
            : 'linear-gradient(125deg, rgba(5, 10, 24, 0.66) 0%, rgba(9, 17, 36, 0.26) 50%, rgba(8, 13, 26, 0.28) 100%)',
        }}
      />
    </div>
  );
};

export default FrostBackdrop;
