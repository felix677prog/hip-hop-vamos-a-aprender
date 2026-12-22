import React from 'react';
import type { MascotMood } from '../types';
import { usePersonalization } from '../context/PersonalizationContext';
import { CatMascot } from './CatMascot';

interface MascotAvatarProps {
  mood: MascotMood;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  float?: boolean;
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<MascotAvatarProps['size']>, string> = {
  sm: 'w-11 h-11 rounded-xl p-0.5',
  md: 'w-16 h-16 rounded-2xl p-1',
  lg: 'w-24 h-24 rounded-2xl p-1.5',
  xl: 'w-40 h-40 rounded-3xl p-2',
};

export const MascotAvatar: React.FC<MascotAvatarProps> = ({
  mood,
  size = 'md',
  float = false,
  className = '',
}) => {
  const { pet } = usePersonalization();

  return (
    <div
      className={`${SIZE_CLASSES[size]} bg-canvas border border-hairline flex items-center justify-center overflow-hidden shrink-0 ${
        float ? 'animate-capi-float' : ''
      } ${className}`}
      aria-label={`${pet.name}, tu gato asistente de estudio`}
    >
      <CatMascot config={pet} mood={mood} className="w-full h-full" />
    </div>
  );
};
