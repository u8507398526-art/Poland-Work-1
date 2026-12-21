import { auth } from '../firebase';
import { Language, LocalizedText } from '../types';

export interface VacancyTranslationRequest {
  title: string;
  salary: string;
  shortDescription: string;
  fullDescription: string;
  sourceLang?: Language;
}

export interface VacancyTranslationResult {
  title: LocalizedText;
  salary: LocalizedText;
  shortDescription: LocalizedText;
  fullDescription: LocalizedText;
}

export async function translateVacancyFields(
  payload: VacancyTranslationRequest
): Promise<VacancyTranslationResult> {
  const idToken = await auth.currentUser?.getIdToken();
  if (!idToken) {
    throw new Error('Требуется вход администратора CRM для автоперевода.');
  }

  const response = await fetch('/api/translate-vacancy', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify(payload),
  });

  const data = await response.json().catch(() => null);

  if (!response.ok) {
    throw new Error(data?.error || `Translation failed (${response.status})`);
  }

  return data as VacancyTranslationResult;
}
