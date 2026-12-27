import React from 'react';

export function AnimatedMeasure({progress, value, color = '#173038'}) {
  const fraction = Math.min(100, Math.max(0, value)) / 100;
  const length = Math.min(1, Math.max(0, progress)) * fraction;
  return <div>
    <div style={{font: '600 24px Arial', color}}>{Math.round(length * 100)}%</div>
    <div style={{width: '100%', height: 24, background: '#2732332b'}}>
      <div style={{width: length * 100 + '%', height: '100%', background: color}} />
    </div>
  </div>;
}
