export interface DayIndexEntry {
  date: string;
  title: string;
  topics: string[];
}

export interface ContentIndex {
  days: DayIndexEntry[];
}

export interface Sentence {
  text: string;
  start?: number | null;
  end?: number | null;
  paragraph?: number;
}

export interface VocabularyItem {
  word: string;
  meaning: string;
}

export interface ArticleImage {
  file?: string | null;
  alt?: string | null;
  credit?: string | null;
  href?: string | null;
}

export interface Article {
  id: string;
  title: string;
  audio?: string | null;
  image?: ArticleImage | null;
  sentences: Sentence[];
  vocabulary: VocabularyItem[];
}

export interface SourceLink {
  title: string;
  site: string;
  date: string;
  href: string;
}

export interface DayContent {
  date: string;
  title: string;
  summary: string;
  level: string;
  topics: string[];
  articles: Article[];
  sources: SourceLink[];
  notes?: string | null;
}
