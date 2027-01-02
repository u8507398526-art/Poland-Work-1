import React from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { ShieldCheck } from 'lucide-react';
import { Language } from '../types';
import polaroidHousingImg from '../assets/images/polaroid_housing_1798883611354.jpg';
import polaroidContractImg from '../assets/images/polaroid_contract_1798883610835.jpg';
import polaroidArrivalImg from '../assets/images/polaroid_arrival_1798883611819.jpg';

interface TrustPolaroidsSectionProps {
  lang: Language;
}

interface PolaroidItem {
  id: string;
  image: string;
  alt: Record<Language, string>;
  handCaption: Record<Language, string>;
  subtext: Record<Language, string>;
  stamp: Record<Language, string>;
  rot: string;
  tapeColor: string;
}

const POLAROIDS: PolaroidItem[] = [
  {
    id: 'arrival',
    image: polaroidArrivalImg,
    alt: {
      ru: 'Встреча кандидатов координатором на вокзале в Польше',
      ua: 'Зустріч кандидатів координатором на вокзалі у Польщі',
      pl: 'Powitanie kandydatów przez koordynatora na dworcu w Polsce',
    },
    handCaption: {
      ru: 'встречаем и сопровождаем на месте ✍️',
      ua: 'зустрічаємо та супроводжуємо на місці ✍️',
      pl: 'witamy i pomagamy od pierwszego dnia ✍️',
    },
    subtext: {
      ru: 'Координатор подскажет маршрут, встретит по приезду и поможет спокойно заселиться.',
      ua: 'Координатор підкаже маршрут, зустріне після приїзду та допоможе спокійно заселитися.',
      pl: 'Koordynator podpowie dojazd, odbierze na miejscu i pomoże z zakwaterowaniem.',
    },
    stamp: {
      ru: 'ВСТРЕЧА 24/7',
      ua: 'ЗУСТРІЧ 24/7',
      pl: 'OPIEKA 24/7',
    },
    rot: '-rotate-2 hover:rotate-0',
    tapeColor: 'bg-[#FFC837]/75',
  },
  {
    id: 'contract',
    image: polaroidContractImg,
    alt: {
      ru: 'Подписание официального трудового договора в Польше',
      ua: 'Підписання офіційного трудового договору у Польщі',
      pl: 'Podpisanie oficjalnej umowy o pracę w Polsce',
    },
    handCaption: {
      ru: 'официальный договор с 1-го дня',
      ua: 'офіційний договір з 1-го дня',
      pl: 'oficjalna umowa od 1. dnia',
    },
    subtext: {
      ru: 'Прозрачные условия, страховка ZUS и бесплатное трудоустройство без скрытых комиссий.',
      ua: 'Прозорі умови, страхування ZUS та безкоштовне працевлаштування без прихованих комісій.',
      pl: 'Przejrzyste warunki, ubezpieczenie ZUS i bezpłatna rekrutacja bez ukrytych opłat.',
    },
    stamp: {
      ru: 'ОФИЦИАЛЬНО',
      ua: 'ОФІЦІЙНО',
      pl: 'LEGALNIE',
    },
    rot: 'rotate-1 hover:rotate-0',
    tapeColor: 'bg-[#2EC4B6]/65',
  },
  {
    id: 'housing',
    image: polaroidHousingImg,
    alt: {
      ru: 'Проверенные чистые комнаты для проживания работников',
      ua: 'Перевірені чисті кімнати для проживання працівників',
      pl: 'Sprawdzone, czyste pokoje pracownicze',
    },
    handCaption: {
      ru: 'уютное проверенное жильё',
      ua: 'затишне перевірене житло',
      pl: 'sprawdzone, zadbane mieszkania',
    },
    subtext: {
      ru: 'Заранее сообщаем условия проживания и стоимость до выезда — никаких сюрпризов.',
      ua: 'Заздалегідь повідомляємо умови проживання та вартість до виїзду — жодних сюрпризів.',
      pl: 'Z góry podajemy warunki i koszt zakwaterowania przed wyjazdem — bez niespodzianek.',
    },
    stamp: {
      ru: 'ПРОВЕРЕНО',
      ua: 'ПЕРЕВІРЕНО',
      pl: 'SPRAWDZONE',
    },
    rot: '-rotate-1 hover:rotate-0',
    tapeColor: 'bg-[#FF6B35]/55',
  },
];

export const TrustPolaroidsSection = React.memo(function TrustPolaroidsSection({
  lang,
}: TrustPolaroidsSectionProps) {
  const prefersReducedMotion = useReducedMotion();

  return (
    <section className="mt-14">
      <div className="mb-7 flex flex-wrap items-end justify-between gap-3">
        <div>
          <span className="inline-flex items-center gap-1.5 text-xs font-black tracking-wider text-[#0F6B62] uppercase">
            <ShieldCheck className="h-4 w-4 text-[#2EC4B6]" />
            <span>
              {lang === 'pl'
                ? 'Paszport zaufania Help Work'
                : lang === 'ua'
                  ? 'Паспорт довіри Help Work'
                  : 'Паспорт доверия Help Work'}
            </span>
          </span>
          <h2 className="mt-1 text-2xl font-black tracking-tight text-[#2E1065] sm:text-3xl">
            {lang === 'pl'
              ? 'Jak naprawdę wygląda wyjazd z nami'
              : lang === 'ua'
                ? 'Як насправді проходить виїзд із нами'
                : 'Как на самом деле проходит выезд с нами'}
          </h2>
        </div>
        <span className="font-hand text-2xl font-bold text-[#C84312]">
          {lang === 'pl'
            ? 'bez pośredników-oszustów ✓'
            : lang === 'ua'
              ? 'працюємо чесно й офіційно ✓'
              : 'работаем честно и официально ✓'}
        </span>
      </div>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
        {POLAROIDS.map((item, idx) => (
          <motion.figure
            key={item.id}
            initial={prefersReducedMotion ? false : { opacity: 0, y: 18 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.15 }}
            transition={{
              duration: 0.4,
              delay: prefersReducedMotion ? 0 : idx * 0.08,
              ease: [0.22, 1, 0.36, 1],
            }}
            className={`group relative rounded-2xl border border-[#4C1D95]/15 bg-white p-3.5 pb-5 shadow-lg shadow-[#4C1D95]/10 transition-transform duration-300 ${item.rot}`}
          >
            {/* Semi-transparent washi tape at top */}
            <span
              aria-hidden="true"
              className={`pointer-events-none absolute -top-2.5 left-1/2 h-5 w-20 -translate-x-1/2 -rotate-2 rounded-xs opacity-85 shadow-2xs ${item.tapeColor}`}
            />

            {/* Photo frame */}
            <div className="relative aspect-[4/3] w-full overflow-hidden rounded-xl bg-[#F5F0FF]">
              <img
                src={item.image}
                alt={item.alt[lang]}
                loading="lazy"
                decoding="async"
                className="h-full w-full object-cover object-center transition-transform duration-500 group-hover:scale-[1.03]"
              />
              <span className="passport-stamp absolute right-2.5 bottom-2.5 -rotate-3 bg-white/92 text-[#4C1D95] shadow-xs">
                {item.stamp[lang]}
              </span>
            </div>

            {/* Polaroid handwritten bottom caption */}
            <figcaption className="mt-3.5 px-1">
              <div className="font-hand text-2xl leading-tight font-bold text-[#2E1065]">
                {item.handCaption[lang]}
              </div>
              <p className="mt-1.5 text-xs leading-relaxed font-semibold text-[#563C7A]">
                {item.subtext[lang]}
              </p>
            </figcaption>
          </motion.figure>
        ))}
      </div>
    </section>
  );
});
