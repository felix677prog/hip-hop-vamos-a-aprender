import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  AppearanceConfig,
  PetConfig,
  loadAppearanceConfig,
  loadPetConfig,
  saveAppearanceConfig,
  savePetConfig,
} from '../utils/pet';

interface PersonalizationContextValue {
  pet: PetConfig;
  setPet: (next: PetConfig) => void;
  updatePet: (patch: Partial<PetConfig>) => void;
  appearance: AppearanceConfig;
  updateAppearance: (patch: Partial<AppearanceConfig>) => void;
  toggleTheme: () => void;
}

const PersonalizationContext = createContext<PersonalizationContextValue | null>(null);

export const PersonalizationProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [pet, setPetState] = useState<PetConfig>(() => loadPetConfig());
  const [appearance, setAppearanceState] = useState<AppearanceConfig>(() => loadAppearanceConfig());

  useEffect(() => {
    const root = document.documentElement;
    if (appearance.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', appearance.theme === 'dark' ? '#0f172a' : '#1d4ed8');
    }
  }, [appearance.theme]);

  const setPet = (next: PetConfig) => {
    setPetState(next);
    savePetConfig(next);
  };

  const updatePet = (patch: Partial<PetConfig>) => {
    setPetState((prev) => {
      const next = { ...prev, ...patch };
      savePetConfig(next);
      return next;
    });
  };

  const updateAppearance = (patch: Partial<AppearanceConfig>) => {
    setAppearanceState((prev) => {
      const next = { ...prev, ...patch };
      saveAppearanceConfig(next);
      return next;
    });
  };

  const toggleTheme = () => {
    updateAppearance({ theme: appearance.theme === 'dark' ? 'light' : 'dark' });
  };

  return (
    <PersonalizationContext.Provider
      value={{ pet, setPet, updatePet, appearance, updateAppearance, toggleTheme }}
    >
      {children}
    </PersonalizationContext.Provider>
  );
};

export function usePersonalization(): PersonalizationContextValue {
  const ctx = useContext(PersonalizationContext);
  if (!ctx) {
    throw new Error('usePersonalization must be used inside PersonalizationProvider');
  }
  return ctx;
}
