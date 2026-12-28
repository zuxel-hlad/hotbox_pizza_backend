export const toLikePattern = (value: string): string => `%${value.trim().replace(/[\\%_]/g, '\\$&')}%`;
