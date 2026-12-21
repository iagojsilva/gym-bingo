// Compact shapes the app keeps. We store and send only what the boards need,
// never the full Hevy workout payload.

export type SetType = "normal" | "warmup" | "dropset" | "failure";

export interface SetSummary {
  type: SetType;
  reps: number | null;
  weightKg: number | null;
  durationS: number | null;
}

export interface ExerciseSummary {
  templateId: string;
  title: string;
  sets: SetSummary[];
}

export interface WorkoutSummary {
  id: string;
  title: string;
  start: string; // ISO 8601
  exercises: ExerciseSummary[];
}

export interface TemplateLite {
  id: string;
  title: string;
  primary: string;
  secondary: string[];
  equipment: string;
  custom: boolean;
}

export type WeightUnit = "kg" | "lbs";

export interface UserLite {
  username: string;
  profilePic: string | null;
  weightUnit: WeightUnit;
}

export interface BingoData {
  user: UserLite;
  workouts: WorkoutSummary[];
  templates: TemplateLite[];
}
