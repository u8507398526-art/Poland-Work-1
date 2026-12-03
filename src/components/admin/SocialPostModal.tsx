import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Check, Copy, Send, Sparkles, X } from 'lucide-react';
import { translations } from '../../i18n/translations';
import { Category, City, Language, Vacancy } from '../../types';
import {
  buildVacancyDirectUrl,
  generateSocialPost,
  SocialPlatform,
} from '../../utils/postGenerator';

interface SocialPostModalProps {
  vacancy: Vacancy | null;
  cities: City[];
  categories: Category[];
  uiLang: Language;
  onClose: () => void;
}

export function SocialPostModal({
  vacancy,
  cities,
  categories,
  uiLang,
  onClose,
}: SocialPostModalProps) {
  const dict = translations[uiLang];
  const vt = dict.admin.vacanciesTab;

  const [platform, setPlatform] = useState<SocialPlatform>('telegram');
  const [postLang, setPostLang] = useState<Language>(uiLang);
  const [text, setText] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!vacancy) return;
    const city = cities.find((c) => c.id === vacancy.cityId);
    const category = categories.find((c) => c.id === vacancy.categoryId);
    setText(generateSocialPost(vacancy, city, category, postLang, platform));
    setCopied(false);
  }, [vacancy, cities, categories, postLang, platform]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const area = document.createElement('textarea');
      area.value = text;
      document.body.appendChild(area);
      area.select();
      document.execCommand('copy');
      document.body.removeChild(area);
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2200);
  };

  const telegramShareHref = vacancy
    ? `https://t.me/share/url?url=${encodeURIComponent(buildVacancyDirectUrl(vacancy.id))}&text=${encodeURIComponent(text)}`
    : '';

  return (
    <AnimatePresence>
      {vacancy && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-[#2E1065]/45 backdrop-blur-sm"
          />

          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 14 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 14 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="glass-panel-strong relative z-10 flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl"
          >
            <div className="flex items-center justify-between border-b border-purple-200/80 px-6 py-4">
              <div className="flex items-center gap-2.5">
                <Sparkles className="h-5 w-5 text-[#9333EA]" />
                <h2 className="text-lg font-extrabold text-[#2E1065]">{vt.postModalTitle}</h2>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-amber-900/20 bg-[#FAF0D7] text-[#5B3E82] hover:bg-[#F3E8FF]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-4 overflow-y-auto p-6">
              {/* Format & Language controls */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="inline-flex rounded-xl border border-amber-900/20 bg-[#FAF0D7] p-1">
                  <button
                    type="button"
                    onClick={() => setPlatform('telegram')}
                    className={`rounded-lg px-3 py-1.5 text-xs font-bold transition-colors whitespace-nowrap ${
                      platform === 'telegram'
                        ? 'bg-[#9333EA] text-white'
                        : 'text-[#5B3E82] hover:text-[#2E1065]'
                    }`}
                  >
                    {vt.postFormatTg}
                  </button>
                  <button
                    type="button"
                    onClick={() => setPlatform('viber')}
                    className={`rounded-lg px-3 py-1.5 text-xs font-bold transition-colors whitespace-nowrap ${
                      platform === 'viber'
                        ? 'bg-[#9333EA] text-white'
                        : 'text-[#5B3E82] hover:text-[#2E1065]'
                    }`}
                  >
                    Viber
                  </button>
                  <button
                    type="button"
                    onClick={() => setPlatform('facebook')}
                    className={`rounded-lg px-3 py-1.5 text-xs font-bold transition-colors whitespace-nowrap ${
                      platform === 'facebook'
                        ? 'bg-[#9333EA] text-white'
                        : 'text-[#5B3E82] hover:text-[#2E1065]'
                    }`}
                  >
                    {vt.postFormatFb}
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-[#6B4C8A]">{vt.postLangLabel}:</span>
                  <div className="inline-flex rounded-xl border border-amber-900/20 bg-[#FAF0D7] p-1">
                    {(['ua', 'pl', 'ru'] as Language[]).map((l) => (
                      <button
                        key={l}
                        type="button"
                        onClick={() => setPostLang(l)}
                        className={`rounded-lg px-2.5 py-1 text-xs font-bold uppercase transition-colors ${
                          postLang === l
                            ? 'bg-[#9333EA] text-white'
                            : 'text-[#5B3E82] hover:text-[#2E1065]'
                        }`}
                      >
                        {l}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <textarea
                rows={14}
                value={text}
                onChange={(e) => setText(e.target.value)}
                className="w-full rounded-2xl border border-amber-900/20 bg-[#FAF0D7]/95 p-4 text-sm leading-relaxed text-[#2E1065] focus:border-[#9333EA] focus:bg-[#FFF8E6] focus:outline-none focus:ring-2 focus:ring-[#E9D5FF]"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-amber-900/20 bg-[#EFE1B8]/90 px-6 py-4">
              {telegramShareHref ? (
                <a
                  href={telegramShareHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-purple-400/50 bg-[#F3E8FF] px-4 py-2 text-xs font-extrabold text-[#6B21A8] transition-colors hover:border-[#9333EA] hover:bg-[#E9D5FF] whitespace-nowrap"
                >
                  <Send className="h-3.5 w-3.5" />
                  <span>
                    {uiLang === 'pl'
                      ? 'Udostępnij w Telegramie'
                      : uiLang === 'ua'
                        ? 'Відкрити в Telegram'
                        : 'Открыть в Telegram'}
                  </span>
                </a>
              ) : (
                <div />
              )}

              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={onClose}
                  className="min-h-[42px] rounded-xl border border-amber-900/20 bg-[#FAF0D7] px-4 py-2 text-sm font-semibold text-[#5B3E82] hover:bg-[#F3E8FF]"
                >
                  {dict.vacancy.close}
                </button>
                <button
                  type="button"
                  onClick={handleCopy}
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-gradient-to-r from-[#9333EA] to-[#A855F7] px-5 py-2 text-sm font-bold text-white shadow-md shadow-purple-500/25 hover:from-[#7E22CE] hover:to-[#9333EA]"
                >
                  {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                  <span>{copied ? vt.postCopied : vt.copyPost}</span>
                </button>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
