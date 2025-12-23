
export enum Tool {
  BRUSH = 'BRUSH',
  ERASER = 'ERASER',
  PICKER = 'PICKER'
}

export interface Layer {
  id: string;
  name: string;
  visible: boolean;
  opacity: number;
  dataUrl?: string; // For saving state
}

export interface DrawingSettings {
  color: string;
  size: number;
  tool: Tool;
}

export interface SavedArtwork {
  id: string;
  name: string;
  timestamp: number;
  thumbnail: string;
  layers: Layer[];
}

export interface AICritique {
  analysis: string;
  suggestions: string[];
  styleGuess?: string;
}

export interface Sticker {
  id: string;
  prompt: string;
  url: string;
  timestamp: number;
}

export interface SearchReference {
  title: string;
  uri: string;
}

export interface PaletteResult {
  colors: string[];
  theme: string;
}
