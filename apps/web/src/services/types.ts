/** Tipos de las respuestas de la API (contrato documentado en docs/api.md). */
import type { LanguageCode, LayoutId, Role, TestKind, TestMetrics, TestMode, TimelinePoint, TrainingReport } from '@manitype/core';

export interface LevelInfo {
  level: number;
  xp: number;
  currentLevelXp: number;
  nextLevelXp: number;
  progress: number;
}

export interface UserSettings {
  uiLanguage: LanguageCode;
  exerciseLanguage: LanguageCode;
  keyboardLayout: LayoutId;
  theme: string;
  accentColor: string | null;
  fontSize: number;
  caretStyle: 'line' | 'block' | 'underline';
  stopOnError: boolean;
  showKeyboard: boolean;
  soundEnabled: boolean;
  testMode: TestMode;
  testDuration: number;
}

export interface Me {
  id: string;
  username: string;
  role: Role;
  createdAt: string;
  profile: {
    displayName: string;
    avatar: string;
    avatarColor: string;
    country: string | null;
    bio: string;
    visibility: 'public' | 'private';
    showStats: boolean;
    xp: number;
    level: LevelInfo;
    currentStreak: number;
    longestStreak: number;
  };
  settings: UserSettings;
  unlockedThemes: string[];
}

export interface IssuedTest {
  id: string;
  text: string;
  kind: TestKind;
  mode: TestMode;
  language: LanguageCode;
  layout: LayoutId;
  durationSeconds: number | null;
  wordCount: number | null;
  stopOnError: boolean;
  isRanked: boolean;
}

export interface UnlockedAchievement {
  code: string;
  name: Record<string, string>;
  description: Record<string, string>;
  icon: string;
  xpReward: number;
  rewardTheme: string | null;
}

export interface ActivityOutcome {
  xpAwarded: number;
  levelBefore: number;
  levelAfter: number;
  streak: number;
  achievements: UnlockedAchievement[];
}

export interface LessonOutcome {
  evaluation: { passed: boolean; stars: 0 | 1 | 2 | 3; recommendation: 'repeat_accuracy' | 'practice_speed' | 'continue' | 'excellent' };
  lessonStars: number;
  lessonCompleted: boolean;
  exercisesCompleted: number;
  exerciseCount: number;
  nextLessonId: number | null;
  bonusXp: number;
}

export interface SubmitOutcome {
  result: TestMetrics & { id: string; status: 'valid' | 'flagged'; flags: string[]; isRanked: boolean; xpAwarded: number; createdAt: string };
  timeline: TimelinePoint[];
  personalRecord: { category: string; isNew: boolean; previousWpm: number | null } | null;
  progress: ActivityOutcome;
  lesson: LessonOutcome | null;
  challenge: { challengeId: string; attempts: number; bestScore: number; improved: boolean; goalMet: boolean; newlyCompleted: boolean; xpReward: number } | null;
}

export interface ResultRow {
  id: string;
  language: LanguageCode;
  kind: TestKind;
  mode: TestMode;
  duration_seconds: number | null;
  wpm: number;
  raw_wpm: number;
  cpm: number;
  accuracy: number;
  consistency: number | null;
  correct_chars: number;
  errors: number;
  elapsed_ms: number;
  score: number;
  is_ranked: boolean;
  status: string;
  created_at: string;
}

export interface Breakdown {
  key: string;
  tests: number;
  avg_wpm: number;
  best_wpm: number;
  avg_accuracy: number;
}

export interface StatsSummary {
  tests: number;
  avgWpm: number;
  bestWpm: number;
  avgAccuracy: number;
  bestAccuracy: number;
  avgConsistency: number | null;
  keystrokes: number;
  words: number;
  errors: number;
  practiceSeconds: number;
  byLanguage: Breakdown[];
  byMode: Breakdown[];
  byKind: Breakdown[];
}

export interface EvolutionPoint {
  bucket: string;
  tests: number;
  avg_wpm: number;
  best_wpm: number;
  avg_accuracy: number;
  practice_ms: number;
}

export interface KeyStatRow {
  item: string;
  attempts: number;
  errors: number;
  errorRate: number;
  avgLatencyMs: number | null;
}

export type { TrainingReport };

export interface CourseSummary {
  slug: string;
  language: LanguageCode;
  layout: LayoutId;
  title: string;
  description: string;
  lessonCount: number;
  completedLessons: number;
}

export interface LessonProgress {
  status: 'in_progress' | 'completed';
  bestWpm: number;
  bestAccuracy: number;
  stars: number;
  attempts: number;
  exerciseStars: Record<string, number>;
  completedAt: string | null;
}

export interface LessonSummary {
  id: number;
  slug: string;
  order: number;
  level: string;
  category: string;
  title: string;
  objective: string;
  newKeys: string;
  targetWpm: number;
  minAccuracy: number;
  exerciseCount: number;
  progress: LessonProgress | null;
}

export interface CourseDetail {
  slug: string;
  language: LanguageCode;
  layout: LayoutId;
  title: string;
  description: string;
  lessons: LessonSummary[];
}

export interface LessonDetail {
  id: number;
  course: { slug: string; language: LanguageCode; layout: LayoutId; title: string };
  slug: string;
  level: string;
  category: string;
  title: string;
  objective: string;
  instructions: string;
  newKeys: string;
  targetWpm: number;
  minAccuracy: number;
  nextLessonId: number | null;
  exercises: { id: number; order: number; kind: string; content: string }[];
  progress: LessonProgress | null;
}

export interface BoardEntry {
  rank: number;
  username: string;
  country: string | null;
  xp: number;
  profilePublic: boolean;
  value: number;
  wpm: number | null;
  accuracy: number | null;
  tests: number | null;
  achievedAt: string | null;
}

export interface Leaderboard {
  type: 'speed' | 'accuracy' | 'score' | 'xp';
  language: string;
  duration: number;
  period: 'all' | 'weekly' | 'monthly';
  computedAt: string;
  entries: BoardEntry[];
  me: BoardEntry | null;
  minTestsForAccuracy: number;
}

export interface Challenge {
  id: string;
  period: 'daily' | 'weekly' | 'monthly';
  language: LanguageCode;
  title: string;
  mode: TestMode;
  durationSeconds: number;
  goalWpm: number;
  goalAccuracy: number;
  xpReward: number;
  startsAt: string;
  endsAt: string;
  participants: number;
  leaderboard: { username: string; country: string | null; xp: number; best_score: number; best_wpm: number; best_accuracy: number; completed: boolean }[];
  myResult: { best_score: number; best_wpm: number; best_accuracy: number; attempts: number; completed: boolean } | null;
  /** Solo en el detalle: texto del desafío (los invitados lo escriben en el navegador). */
  text?: string;
}

export interface GameInfo {
  slug: string;
  name: Record<string, string>;
  description: Record<string, string>;
  config: Record<string, number | string | boolean>;
  myBest: number | null;
  myPlays: number;
}

export interface GameSubmitOutcome {
  result: { id: string; score: number; xpAwarded: number };
  isRecord: boolean;
  previousBest: number | null;
  progress: ActivityOutcome;
}

export interface AchievementInfo {
  code: string;
  category: string;
  name: Record<string, string>;
  description: Record<string, string>;
  icon: string;
  xpReward: number;
  rewardTheme: string | null;
  unlockedAt: string | null;
  progress: number | null;
}

export interface PublicProfile {
  username: string;
  private: boolean;
  isOwner?: boolean;
  displayName?: string;
  avatar?: string;
  avatarColor?: string;
  country?: string | null;
  bio?: string;
  joinedAt?: string;
  level?: LevelInfo;
  currentStreak?: number;
  longestStreak?: number;
  stats?: { tests: number; avg_wpm: number; best_wpm: number; avg_accuracy: number; practice_ms: number } | null;
  records?: { language: string; mode: string; category: string; wpm: number; accuracy: number; achieved_at: string }[];
  achievements?: { code: string; name: Record<string, string>; description: Record<string, string>; icon: string; unlocked_at: string }[];
}

export interface Certificate {
  code: string;
  holderName: string;
  wpm: number;
  accuracy: number;
  language: LanguageCode;
  durationSeconds: number;
  category: 'basic' | 'intermediate' | 'advanced' | 'expert';
  issuedAt: string;
  revoked: boolean;
  revokeReason: string | null;
}

export interface EligibleResult {
  resultId: string;
  wpm: number;
  accuracy: number;
  language: LanguageCode;
  durationSeconds: number;
  category: Certificate['category'];
  createdAt: string;
}

export interface RaceRoomSummary {
  code: string;
  language: LanguageCode;
  participants: number;
  maxParticipants: number;
  host: string | null;
  hostGuest: boolean;
  createdAt: string;
}

export interface RaceParticipant {
  /** Identificador público en la sala (el mensaje `welcome` dice cuál es el tuyo). */
  pid: string;
  username: string;
  guest: boolean;
  ready: boolean;
  connected: boolean;
  progress: number;
  wpm: number | null;
  accuracy: number | null;
  finished: boolean;
  disqualified: boolean;
  position: number | null;
  finishMs: number | null;
}

export interface RaceState {
  code: string;
  language: LanguageCode;
  isPrivate: boolean;
  status: 'waiting' | 'countdown' | 'running' | 'finished';
  host: string | null;
  hostPid: string | null;
  text: string | null;
  startAt: number | null;
  participants: RaceParticipant[];
}

export interface PublicSettings {
  announcement: string;
  registrationOpen: boolean;
  racesEnabled: boolean;
}

export interface GlobalStats {
  users: number;
  tests: number;
  keystrokes: number;
  tests_today: number;
  races: number;
}
