export type CharacterId =
  | "abhimanyu"
  | "jayadratha"
  | "karna"
  | "kaurava_soldier"
  | "dronacharya";

export interface AckCharacter {
  file: string;
  scale: number;
  ring: "single" | "double";
  ringColor: string;
  name: string;
  role?: string;
}

export interface AckManifest {
  anchor: [number, number];
  characters: Record<CharacterId, AckCharacter>;
}

export const CHARACTER_IDS: CharacterId[] = [
  "abhimanyu",
  "jayadratha",
  "karna",
  "kaurava_soldier",
  "dronacharya",
];

const CHARACTER_NAMES: Record<CharacterId, string> = {
  abhimanyu: "Abhimanyu",
  jayadratha: "Jayadratha",
  karna: "Karna",
  kaurava_soldier: "Kaurava Soldier",
  dronacharya: "Dronacharya",
};

interface AckSpriteSpec {
  file: string;
  scale: number;
  ringColor: string;
  role?: string;
  ring?: "single" | "double";
  name?: string;
}

export interface RawAckManifest {
  anchor: [number, number];
  canvasSize?: number;
  sprites?: Partial<Record<CharacterId, AckSpriteSpec>>;
  characters?: Partial<Record<CharacterId, AckSpriteSpec>>;
}

export function normalizeAckManifest(raw: RawAckManifest): AckManifest {
  const source = raw.characters ?? raw.sprites ?? {};
  const characters = {} as Record<CharacterId, AckCharacter>;
  for (const id of CHARACTER_IDS) {
    const spec = source[id];
    if (!spec) throw new Error(`ACK manifest missing ${id}`);
    characters[id] = {
      file: spec.file,
      scale: spec.scale,
      ring: spec.ring ?? (id === "kaurava_soldier" ? "single" : "double"),
      ringColor: spec.ringColor,
      name: spec.name ?? CHARACTER_NAMES[id],
      role: spec.role,
    };
  }
  return { anchor: raw.anchor, characters };
}
