export type EmbeddingTaskType = 'RETRIEVAL_DOCUMENT' | 'RETRIEVAL_QUERY';

export interface EmbeddingProvider {
  readonly modelName: string;
  readonly dimensions: number;
  embedBatch(texts: string[], taskType: EmbeddingTaskType): Promise<number[][]>;
  embedQuery(text: string): Promise<number[]>;
}
