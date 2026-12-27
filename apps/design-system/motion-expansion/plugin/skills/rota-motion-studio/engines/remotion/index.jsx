import React from 'react';
import {AbsoluteFill, Composition, interpolate, registerRoot, useCurrentFrame} from 'remotion';
import {AnimatedMeasure} from './measure.jsx';

const Example = ({label, amount}) => {
  const frame = useCurrentFrame();
  const reveal = interpolate(frame, [8, 61], [0, 1], {
    extrapolateLeft: 'clamp', extrapolateRight: 'clamp',
  });
  return <AbsoluteFill style={{background: '#f2e8d3', color: '#202c2a',
    fontFamily: 'Georgia', justifyContent: 'center', padding: 72, gap: 24}}>
    <div style={{fontSize: 58}}>{label}</div>
    <AnimatedMeasure progress={reveal} value={amount} color="#9e412d" />
    <div style={{font: '20px Arial'}}>Escala ilustrativa</div>
  </AbsoluteFill>;
};

function Root() {
  return <Composition id="Medida" component={Example} width={960} height={540}
    durationInFrames={90} fps={30} defaultProps={{label: 'A escala dá contexto', amount: 78}} />;
}
registerRoot(Root);
