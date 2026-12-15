import {
  CandidateStatus,
  ContactLogChannel,
  DocumentExpiryType,
  DocumentStatus,
  DriverCategory,
  Language,
  LocalizedText,
  PolishLevel,
  SanepidStatus,
  VacancyTag,
} from '../types';

export function pickLocalized(text: LocalizedText | string | undefined, lang: Language): string {
  if (!text) return '';
  if (typeof text === 'string') return text;
  const direct = text[lang]?.trim();
  if (direct) return direct;
  return text.ru?.trim() || text.ua?.trim() || text.pl?.trim() || '';
}

export interface FaqItem {
  q: string;
  a: string;
}

export interface TranslationDict {
  brandTagline: string;
  nav: {
    vacancies: string;
    calculator: string;
    faq: string;
    howItWorks: string;
    leaveResume: string;
    adminLogin: string;
    backToSite: string;
  };
  hero: {
    kicker: string;
    title: string;
    subtitle: string;
    primaryCta: string;
    secondaryCta: string;
    statActive: string;
    statCities: string;
    statOfficial: string;
    statOfficialValue: string;
    statSupport: string;
    statSupportValue: string;
  };
  filters: {
    sectionTitle: string;
    searchPlaceholder: string;
    allCountries: string;
    countryLabel: string;
    allCities: string;
    allCategories: string;
    cityLabel: string;
    categoryLabel: string;
    resetFilters: string;
    foundCount: string;
    emptyTitle: string;
    emptyDesc: string;
    leaveResumeAnyway: string;
    audienceLabel: string;
    audienceAll: string;
    audienceMen: string;
    audienceWomen: string;
    audienceCouples: string;
    showAllVacancies: string;
    collapseVacancies: string;
    showingOf: string;
  };
  tags: Record<VacancyTag, string>;
  vacancy: {
    apply: string;
    share: string;
    calculate: string;
    copied: string;
    details: string;
    fullDescription: string;
    conditionsTitle: string;
    directContactTitle: string;
    checkAvailabilityNote: string;
    checkAvailabilityShort: string;
    checkAvailabilityPrefill: string;
    close: string;
    archived: string;
    active: string;
  };
  contactsWidget: {
    fabLabel: string;
    title: string;
    subtitle: string;
    callNow: string;
    leaveForm: string;
  };
  calculator: {
    sectionTitle: string;
    subtitle: string;
    hourlyRate: string;
    hoursPerMonth: string;
    pitZeroToggle: string;
    pitZeroHint: string;
    housingToggle: string;
    housingDeduction: string;
    housingCustomPlaceholder: string;
    housingDeductedSummary: string;
    ownHousingBonus: string;
    monthlyNetPln: string;
    approxEur: string;
    approxUah: string;
    effectiveRate: string;
    findVacanciesCta: string;
    calculatingForVacancy: string;
    disclaimer: string;
  };
  faq: {
    sectionTitle: string;
    subtitle: string;
    items: FaqItem[];
  };
  ctaBanner: {
    title: string;
    subtitle: string;
    button: string;
  };
  howItWorks: {
    title: string;
    step1Title: string;
    step1Desc: string;
    step2Title: string;
    step2Desc: string;
    step3Title: string;
    step3Desc: string;
    step4Title: string;
    step4Desc: string;
  };
  documentsChecklist: {
    title: string;
    subtitle: string;
    items: string[];
    photoRule: string;
    sendHint: string;
    copyList: string;
    copied: string;
  };
  footer: {
    rights: string;
    location: string;
    leaveResume: string;
    adminAccess: string;
    rodoPolicyLink: string;
  };
  form: {
    titleApply: string;
    titleReserve: string;
    reserveHint: string;
    selectedVacancy: string;
    fullName: string;
    fullNamePlaceholder: string;
    phone: string;
    phonePlaceholder: string;
    messengers: string;
    telegramUsername: string;
    telegramPlaceholder: string;
    age: string;
    agePlaceholder: string;
    currentCity: string;
    currentCityPlaceholder: string;
    sphere: string;
    sphereCustomOption: string;
    customSpherePlaceholder: string;
    experience: string;
    experiencePlaceholder: string;
    documentStatus: string;
    polishLevel: string;
    sanepid: string;
    hasDriverLicense: string;
    driverCategories: string;
    hasOwnCar: string;
    needsHousing: string;
    yes: string;
    no: string;
    comment: string;
    commentPlaceholder: string;
    rodoText: string;
    readRodo: string;
    submit: string;
    submitting: string;
    requiredError: string;
    phoneError: string;
    rodoError: string;
    successTitle: string;
    successSubtitle: string;
    successClose: string;
  };
  documentStatuses: Record<DocumentStatus, string>;
  documentExpiryTypes: Record<DocumentExpiryType, string>;
  polishLevels: Record<PolishLevel, string>;
  sanepidStatuses: Record<SanepidStatus, string>;
  driverCategories: Record<DriverCategory, string>;
  candidateStatuses: Record<CandidateStatus, string>;
  contactChannels: Record<ContactLogChannel, string>;
  admin: {
    panelTitle: string;
    loginTitle: string;
    loginSubtitle: string;
    googleLoginButton: string;
    signingIn: string;
    accessDeniedTitle: string;
    accessDeniedDesc: string;
    switchAccount: string;
    cloudConnected: string;
    logout: string;
    tabs: {
      dashboard: string;
      vacancies: string;
      candidates: string;
      payouts: string;
      settings: string;
    };
    dashboard: {
      activeVacancies: string;
      totalCandidates: string;
      newToday: string;
      expiringDocs: string;
      statusBreakdown: string;
      reminderTitle: string;
      reminderSubtitle: string;
      reminderEmpty: string;
      upcomingCallsTitle: string;
      upcomingCallsEmpty: string;
      openCard: string;
      daysLeft: string;
      expiredDays: string;
      expiresToday: string;
      recentCandidates: string;
    };
    vacanciesTab: {
      addNew: string;
      editVacancy: string;
      createVacancy: string;
      allStatuses: string;
      searchPlaceholder: string;
      duplicate: string;
      archive: string;
      restore: string;
      delete: string;
      confirmDelete: string;
      createPost: string;
      copyDirectLink: string;
      linkCopied: string;
      singleLangMode: string;
      multiLangMode: string;
      titleLabel: string;
      cityLabel: string;
      categoryLabel: string;
      salaryLabel: string;
      tagsLabel: string;
      shortDescLabel: string;
      fullDescLabel: string;
      statusLabel: string;
      save: string;
      cancel: string;
      postModalTitle: string;
      postFormatFb: string;
      postFormatTg: string;
      postLangLabel: string;
      copyPost: string;
      postCopied: string;
    };
    candidatesTab: {
      viewList: string;
      viewKanban: string;
      dragHint: string;
      searchPlaceholder: string;
      allSpheres: string;
      allCities: string;
      allDocs: string;
      allPolish: string;
      allSanepid: string;
      allDrivers: string;
      allHousing: string;
      allVacancies: string;
      allStatuses: string;
      expiringOnly: string;
      exportCsv: string;
      resetFilters: string;
      countLabel: string;
      emptyState: string;
      generalBase: string;
      recruiterNotes: string;
      recruiterNotesPlaceholder: string;
      docExpirySection: string;
      docExpiryDate: string;
      docExpiryType: string;
      nextCallSection: string;
      nextCallDate: string;
      contactHistoryTitle: string;
      contactHistoryEmpty: string;
      addLogPlaceholder: string;
      addLogButton: string;
      quickContact: string;
      call: string;
      saveChanges: string;
      savedToast: string;
      deleteCandidate: string;
      confirmDelete: string;
      renewalSoon: string;
      urgentExpiry: string;
      expiredLabel: string;
      ageYears: string;
      ownCarYes: string;
      housingNeeded: string;
      housingNotNeeded: string;
      experienceLabel: string;
      commentLabel: string;
      appliedFor: string;
      submittedAt: string;
    };
    settingsTab: {
      contactsTitle: string;
      contactsSubtitle: string;
      agencyPhone: string;
      agencyTelegram: string;
      agencyWhatsapp: string;
      agencyViber: string;
      workingHoursRu: string;
      workingHoursUa: string;
      workingHoursPl: string;
      saveContacts: string;
      telegramTitle: string;
      telegramSubtitle: string;
      botToken: string;
      chatId: string;
      enableNotifications: string;
      sendTest: string;
      sendingTest: string;
      testSuccess: string;
      testFailed: string;
      botGuideTitle: string;
      botGuideSteps: string[];
      saveTelegram: string;
      saved: string;
      categoriesTitle: string;
      citiesTitle: string;
      addItem: string;
      nameRu: string;
      nameUa: string;
      namePl: string;
      backupTitle: string;
      backupDesc: string;
      exportJson: string;
      importJson: string;
      resetDemo: string;
      importSuccess: string;
      importError: string;
      resetConfirm: string;
    };
  };
}

export const translations: Record<Language, TranslationDict> = {
  ru: {
    brandTagline: 'Официальная работа в Польше и в странах Евросоюза',
    nav: {
      vacancies: 'Вакансии',
      calculator: 'Калькулятор',
      faq: 'Вопросы',
      howItWorks: 'Как устроиться',
      leaveResume: 'Оставить анкету в базу',
      adminLogin: 'Вход для рекрутера',
      backToSite: 'На сайт',
    },
    hero: {
      kicker: 'Официальная работа в Польше и в странах Евросоюза',
      title: 'Официальная работа в Польше и в странах Евросоюза с жильём и поддержкой на каждом этапе',
      subtitle:
        'Подбираем проверенные вакансии на складах, производстве, в логистике и сервисе. Бесплатное оформление, помощь с документами и сопровождение на вашем языке.',
      primaryCta: 'Смотреть вакансии',
      secondaryCta: 'Оставить анкету в базу',
      statActive: 'Актуальных вакансий',
      statCities: 'Городов Европы',
      statOfficial: 'Оформление',
      statOfficialValue: '100% легально',
      statSupport: 'Ответ рекрутера',
      statSupportValue: 'До 2 часов',
    },
    filters: {
      sectionTitle: 'Актуальные вакансии',
      searchPlaceholder: 'Поиск по должности, стране, городу или условиям...',
      allCountries: 'Все страны',
      countryLabel: 'Страна',
      allCities: 'Все города',
      allCategories: 'Все сферы',
      cityLabel: 'Город',
      categoryLabel: 'Сфера',
      resetFilters: 'Сбросить фильтры',
      foundCount: 'Найдено вакансий',
      emptyTitle: 'По выбранным параметрам вакансий пока нет',
      emptyDesc:
        'Заполняйте анкету и указывайте город — вышлю вам все актуальные вакансии на сегодняшний день. Если нужны вакансии вблизи Варшавы или в другом регионе, напишите об этом — скину все актуальные предложения в данном регионе.',
      leaveResumeAnyway: 'Оставить анкету в базу',
      audienceLabel: 'Для кого',
      audienceAll: 'Все',
      audienceMen: 'Мужчины',
      audienceWomen: 'Женщины',
      audienceCouples: 'Пары',
      showAllVacancies: 'Показать все вакансии',
      collapseVacancies: 'Свернуть список',
      showingOf: 'Показано {shown} из {total}',
    },
    tags: {
      housing: 'С жильём',
      noExperience: 'Без опыта',
      forMen: 'Для мужчин',
      forWomen: 'Для женщин',
      forCouples: 'Для пар',
      urgent: 'Срочно',
    },
    vacancy: {
      apply: 'Откликнуться',
      share: 'Поделиться',
      calculate: 'Посчитать',
      copied: 'Ссылка и текст вакансии скопированы',
      details: 'Подробнее',
      fullDescription: 'Описание и условия работы',
      conditionsTitle: 'Преимущества вакансии',
      directContactTitle: 'Быстрая связь с координатором',
      checkAvailabilityNote: 'Напишите нам, чтобы уточнить, актуальна ли эта вакансия.',
      checkAvailabilityShort: 'Напишите, чтобы уточнить, актуальна ли эта вакансия',
      checkAvailabilityPrefill: 'Здравствуйте! Подскажите, пожалуйста, актуальна ли эта вакансия:',
      close: 'Закрыть',
      archived: 'В архиве',
      active: 'Активна',
    },
    contactsWidget: {
      fabLabel: 'Связаться',
      title: 'Свяжитесь с Help Work',
      subtitle: 'Позвоните или напишите в удобный мессенджер',
      callNow: 'Позвонить',
      leaveForm: 'Оставить анкету',
    },
    calculator: {
      sectionTitle: 'Калькулятор зарплаты нетто',
      subtitle: 'Прикиньте ваш ориентировочный доход «на руки» в Польше за месяц с учётом часов, льготы PIT-0 до 26 лет и жилья.',
      hourlyRate: 'Ставка нетто (зл/час)',
      hoursPerMonth: 'Часов в месяц',
      pitZeroToggle: 'Мне до 26 лет / статус студента (льгота PIT-0)',
      pitZeroHint: 'Освобождение от подоходного налога добавляет в среднем +12% к ставке нетто.',
      housingToggle: 'Жильё от работодателя (ориентировочная доплата)',
      housingDeduction: 'Вычет за жильё (зл/мес)',
      housingCustomPlaceholder: 'Своя сумма',
      housingDeductedSummary: 'Вычет за жильё',
      ownHousingBonus: 'Своё жильё — без вычета за проживание',
      monthlyNetPln: 'Итого на руки в месяц',
      approxEur: 'Около в EUR',
      approxUah: 'Около в UAH',
      effectiveRate: 'Итоговая ставка',
      findVacanciesCta: 'Подобрать вакансию',
      calculatingForVacancy: 'Расчёт по вакансии',
      disclaimer: 'Расчёт ориентировочный. Точная ставка и размер доплаты за жильё зависят от выбранной вакансии и договора.',
    },
    faq: {
      sectionTitle: 'Частые вопросы (FAQ)',
      subtitle: 'Коротко и честно о документах, договорах, авансах и трудоустройстве в Польше.',
      items: [
        {
          q: 'Чем отличается Umowa zlecenie от Umowa o pracę?',
          a: 'Umowa zlecenie даёт гибкий график, больше рабочих часов и освобождение от ZUS/налогов для студентов до 26 лет. Umowa o pracę гарантирует оплачиваемый отпуск, больничные и стабильную ставку — оба договора полностью официальны.',
        },
        {
          q: 'Можно ли получить аванс (zaliczka) до первой зарплаты?',
          a: 'Да, на большинстве наших вакансий доступен первый аванс уже после 5–7 отработанных смен (обычно 300–500 зл на польскую карту или наличными).',
        },
        {
          q: 'Что делать, если нет санитарной книжки (Książeczka sanepidowska)?',
          a: 'Не проблема — если вакансия требует санкнижку, координатор запишет вас на анализы в первый день приезда. Оформление занимает 3–5 рабочих дней.',
        },
        {
          q: 'Какие документы подходят для официальной работы?',
          a: 'Мы трудоустраиваем по PESEL UKR, карте побыту, рабочей визе, биометрии (с оформлением Oświadczenie) и паспорту ЕС. Также помогаем продлить документы.',
        },
        {
          q: 'Как работает льгота PIT-0 до 26 лет?',
          a: 'В Польше сотрудники младше 26 лет освобождены от подоходного налога PIT (до лимита 85 528 зл в год), благодаря чему ставка нетто на руки выше примерно на 10–12%.',
        },
        {
          q: 'Сколько стоят услуги агентства Help Work для кандидата?',
          a: 'Все услуги по подбору вакансии, консультации и оформлению на работу для соискателей полностью бесплатны.',
        },
      ],
    },
    ctaBanner: {
      title: 'Не нашли подходящую вакансию сегодня?',
      subtitle:
        'Заполняйте анкету, указывайте город — вышлю вам все актуальные вакансии на сегодняшний день. Если вам нужны вакансии вблизи Варшавы или в другом регионе, напишите об этом — скину все актуальные вакансии в данном регионе.',
      button: 'Оставить анкету в базу',
    },
    howItWorks: {
      title: 'Четыре простых шага к новой работе',
      step1Title: '01. Выбрать вакансию',
      step1Desc: 'Подберите подходящее предложение по городу, ставке, сфере и условиям жилья.',
      step2Title: '02. Связаться или оставить анкету',
      step2Desc: 'Позвоните по номеру, напишите нам или оставьте короткую анкету с контактами для связи.',
      step3Title: '03. Пройти консультацию в мессенджере',
      step3Desc: 'Рекрутер уточнит график, документы и ответит на все вопросы в Telegram, WhatsApp или Viber.',
      step4Title: '04. Подписать договор',
      step4Desc: 'Оформляем официальный договор (Umowa zlecenie / o pracę) и сопровождаем при выходе на работу.',
    },
    documentsChecklist: {
      title: 'Что нужно подготовить для оформления',
      subtitle: 'Подготовьте данные и фото документов заранее — это ускорит оформление договора и выход на работу.',
      items: [
        'ФИО, вакансию, номер Viber, польский номер телефона, e-mail.',
        'Паспорт (страницы с данными, визами, штампами въезда/выезда).',
        'Карту побыту (обе стороны), децизию, PESEL и другие документы, подтверждающие легальность пребывания и право на работу.',
        'SANEPID — если требуется по вакансии.',
      ],
      photoRule: 'Фото документов — чёткие, ровные, без бликов, пальцев и посторонних предметов!',
      sendHint: 'Отправить данные и фото документов:',
      copyList: 'Скопировать список',
      copied: 'Список документов скопирован',
    },
    footer: {
      rights: 'Официальная работа в Польше и в странах Евросоюза',
      location: 'Польша · Чехия · Литва · Бельгия · Германия · Испания · Франция',
      leaveResume: 'Оставить анкету в базу',
      adminAccess: 'Админ-панель (CRM)',
      rodoPolicyLink: 'Политика RODO',
    },
    form: {
      titleApply: 'Отклик на вакансию',
      titleReserve: 'Анкета кандидата в базу',
      reserveHint:
        'Заполняйте анкету, указывайте город — вышлю вам все актуальные вакансии на сегодняшний день. Если вам нужны вакансии вблизи Варшавы или в другом регионе, напишите об этом — скину все актуальные вакансии в данном регионе.',
      selectedVacancy: 'Выбранная вакансия',
      fullName: 'Имя и фамилия',
      fullNamePlaceholder: 'Например: Александр Коваленко',
      phone: 'Номер телефона',
      phonePlaceholder: '+48 500 123 456',
      messengers: 'Мессенджеры для связи',
      telegramUsername: 'Telegram @username',
      telegramPlaceholder: '@username',
      age: 'Возраст (полных лет)',
      agePlaceholder: 'Например: 31',
      currentCity: 'Город проживания сейчас',
      currentCityPlaceholder: 'Например: Варшава / Киев',
      sphere: 'Интересующее направление',
      sphereCustomOption: 'Другое (указать свой вариант)',
      customSpherePlaceholder: 'Укажите желаемую профессию',
      experience: 'Опыт работы',
      experiencePlaceholder: 'Где раньше работали и чем занимались?',
      documentStatus: 'Статус документов в Польше',
      polishLevel: 'Уровень польского языка',
      sanepid: 'Санитарная книжка (Książeczka sanepidowska)',
      hasDriverLicense: 'Водительские права',
      driverCategories: 'Категории прав',
      hasOwnCar: 'Есть собственный автомобиль',
      needsHousing: 'Нужно ли жильё от работодателя?',
      yes: 'Да',
      no: 'Нет',
      comment: 'Комментарий',
      commentPlaceholder:
        'Укажите нужный регион (например: вблизи Варшавы), когда готовы приступить, пожелания по графику...',
      rodoText:
        'Я даю согласие на обработку моих персональных данных в целях подбора персонала согласно регламенту RODO (GDPR).',
      readRodo: 'Читать политику конфиденциальности (RODO)',
      submit: 'Отправить анкету',
      submitting: 'Отправляем...',
      requiredError: 'Пожалуйста, заполните обязательные поля',
      phoneError: 'Укажите корректный номер телефона (минимум 9 цифр)',
      rodoError: 'Необходимо подтвердить согласие на обработку данных (RODO)',
      successTitle: 'Анкета успешно отправлена!',
      successSubtitle:
        'Спасибо за обращение! Наш координатор уже получил вашу заявку и свяжется с вами в ближайшее время.',
      successClose: 'Вернуться к вакансиям',
    },
    documentStatuses: {
      pesel_ukr: 'PESEL UKR',
      karta_pobytu: 'Карта побыту',
      work_visa: 'Рабочая виза',
      biometrics: 'Биометрия / Безвиз',
      eu_citizen: 'Гражданство ЕС',
      other: 'Другое',
    },
    documentExpiryTypes: {
      work_visa: 'Рабочая виза',
      karta_pobytu: 'Карта побыту',
      biometrics: 'Биометрия / Безвиз',
      pesel_ukr: 'PESEL UKR',
      work_permit: 'Освядчение / Зезволение',
      other: 'Другой документ',
    },
    polishLevels: {
      none: 'Не знаю',
      basic: 'Базовый / Понимаю',
      conversational: 'Разговорный',
      fluent: 'Свободный',
    },
    sanepidStatuses: {
      has: 'Есть',
      no: 'Нет',
      willing: 'Готов(а) сделать',
    },
    driverCategories: {
      B: 'B',
      C: 'C',
      'C+E': 'C+E',
      D: 'D',
      UDT: 'UDT / погрузчик',
    },
    candidateStatuses: {
      new: 'Новый',
      in_progress: 'В работе',
      reserve: 'Резерв',
      employed: 'Трудоустроен',
      rejected: 'Отказ',
    },
    contactChannels: {
      phone: 'Звонок',
      telegram: 'Telegram',
      whatsapp: 'WhatsApp',
      viber: 'Viber',
      note: 'Заметка',
    },
    admin: {
      panelTitle: 'Help Work CRM',
      loginTitle: 'Вход в облачную CRM',
      loginSubtitle: 'Авторизация через Google для управления вакансиями, контактами и базой кандидатов в Firebase',
      googleLoginButton: 'Войти через Google',
      signingIn: 'Выполняется вход...',
      accessDeniedTitle: 'Доступ ограничен',
      accessDeniedDesc: 'У этого аккаунта нет прав для входа в CRM-систему. Раздел доступен только авторизованным администраторам.',
      switchAccount: 'Сменить аккаунт Google',
      cloudConnected: 'Firebase Cloud синхронизирован',
      logout: 'Выйти',
      tabs: {
        dashboard: 'Дашборд',
        vacancies: 'Вакансии',
        candidates: 'Кандидаты (CRM)',
        payouts: 'Выплаты',
        settings: 'Настройки',
      },
      dashboard: {
        activeVacancies: 'Активных вакансий',
        totalCandidates: 'Кандидатов в базе',
        newToday: 'Новых за сегодня',
        expiringDocs: 'Истекают документы',
        statusBreakdown: 'Распределение по статусам',
        reminderTitle: 'Сроки документов (Напоминалка)',
        reminderSubtitle: 'Кандидаты, у которых срок визы, карты побыту или разрешения истекает в ближайшие 30 дней или уже истёк',
        reminderEmpty: 'Все документы в порядке — срочных продлений в ближайшие 30 дней нет.',
        upcomingCallsTitle: 'Запланированные созвоны',
        upcomingCallsEmpty: 'Нет запланированных созвонов — укажите дату следующего контакта в карточке кандидата.',
        openCard: 'Открыть карточку',
        daysLeft: 'Осталось {n} дн.',
        expiredDays: 'Просрочено на {n} дн.',
        expiresToday: 'Истекает сегодня!',
        recentCandidates: 'Последние заявки',
      },
      vacanciesTab: {
        addNew: 'Добавить вакансию',
        editVacancy: 'Редактировать вакансию',
        createVacancy: 'Новая вакансия',
        allStatuses: 'Все статусы',
        searchPlaceholder: 'Поиск вакансии...',
        duplicate: 'Дублировать',
        archive: 'В архив',
        restore: 'Опубликовать',
        delete: 'Удалить',
        confirmDelete: 'Удалить эту вакансию безвозвратно?',
        createPost: 'Создать пост (FB / TG)',
        copyDirectLink: 'Ссылка',
        linkCopied: 'Прямая ссылка на вакансию скопирована!',
        singleLangMode: 'Единое описание',
        multiLangMode: 'Переводы UA / PL / RU',
        titleLabel: 'Название вакансии',
        cityLabel: 'Город',
        categoryLabel: 'Категория / сфера',
        salaryLabel: 'Зарплата (например: 28–32 зл/час нетто)',
        tagsLabel: 'Теги условий',
        shortDescLabel: 'Краткое описание (для карточки)',
        fullDescLabel: 'Полное описание (условия, график, требования)',
        statusLabel: 'Статус публикации',
        save: 'Сохранить',
        cancel: 'Отмена',
        postModalTitle: 'Генератор поста для соцсетей',
        postFormatFb: 'Facebook группа',
        postFormatTg: 'Telegram канал',
        postLangLabel: 'Язык поста',
        copyPost: 'Скопировать пост',
        postCopied: 'Пост скопирован в буфер обмена!',
      },
      candidatesTab: {
        viewList: 'Список',
        viewKanban: 'Канбан-воронка',
        dragHint: 'Перетаскивайте карточки между колонками, чтобы обновить этап кандидата в облачной CRM.',
        searchPlaceholder: 'Поиск по имени, телефону или опыту...',
        allSpheres: 'Все сферы',
        allCities: 'Все города',
        allDocs: 'Все документы',
        allPolish: 'Любой польский',
        allSanepid: 'Санкнижка: любая',
        allDrivers: 'Права: любые',
        allHousing: 'Жильё: любое',
        allVacancies: 'Все вакансии',
        allStatuses: 'Все статусы',
        expiringOnly: 'Скоро истекают документы',
        exportCsv: 'Экспорт CSV (Excel)',
        resetFilters: 'Сбросить',
        countLabel: 'Показано кандидатов',
        emptyState: 'По выбранным фильтрам кандидатов не найдено.',
        generalBase: 'Анкета в базу (общая)',
        recruiterNotes: 'Заметки рекрутера (видно только в админке)',
        recruiterNotesPlaceholder: 'Результаты созвона, договорённости, дата выхода...',
        docExpirySection: 'Учёт срока действия документов',
        docExpiryDate: 'Срок действия до',
        docExpiryType: 'Тип документа',
        nextCallSection: 'Следующий созвон / касание',
        nextCallDate: 'Дата следующего контакта',
        contactHistoryTitle: 'История контактов',
        contactHistoryEmpty: 'История контактов пока пуста — добавьте запись после звонка или переписки.',
        addLogPlaceholder: 'О чём договорились с кандидатом?...',
        addLogButton: 'Добавить в историю',
        quickContact: 'Быстрая связь',
        call: 'Позвонить',
        saveChanges: 'Сохранить изменения',
        savedToast: 'Карточка кандидата обновлена',
        deleteCandidate: 'Удалить анкету',
        confirmDelete: 'Удалить анкету этого кандидата?',
        renewalSoon: 'Скоро продление: осталось {n} дн.',
        urgentExpiry: 'Срочно: осталось {n} дн.',
        expiredLabel: 'Просрочено на {n} дн.',
        ageYears: 'лет',
        ownCarYes: 'Есть своё авто',
        housingNeeded: 'Нужно жильё',
        housingNotNeeded: 'Своё жильё',
        experienceLabel: 'Опыт работы',
        commentLabel: 'Комментарий кандидата',
        appliedFor: 'Отклик на',
        submittedAt: 'Дата заявки',
      },
      settingsTab: {
        contactsTitle: 'Прямые контакты агентства на сайте',
        contactsSubtitle: 'Отображаются в шаге №2, в карточках вакансий, подвале и кнопке быстрой связи для всех соискателей',
        agencyPhone: 'Телефон для звонков',
        agencyTelegram: 'Telegram (@username или ссылка)',
        agencyWhatsapp: 'Номер WhatsApp',
        agencyViber: 'Номер Viber',
        workingHoursRu: 'График работы (RU)',
        workingHoursUa: 'График работы (UA)',
        workingHoursPl: 'График работы (PL)',
        saveContacts: 'Сохранить контакты',
        telegramTitle: 'Интеграция с Telegram-ботом',
        telegramSubtitle: 'Хранится в защищённом разделе Firebase и отправляет уведомления о заявках в чат рекрутеров',
        botToken: 'Telegram Bot Token',
        chatId: 'Telegram Chat ID',
        enableNotifications: 'Включить автоматические уведомления',
        sendTest: 'Отправить тестовое уведомление',
        sendingTest: 'Отправка...',
        testSuccess: 'Тестовое уведомление успешно отправлено в Telegram!',
        testFailed: 'Не удалось отправить. Проверьте Bot Token, Chat ID и начните диалог с ботом.',
        botGuideTitle: 'Как подключить бота за 1 минуту:',
        botGuideSteps: [
          'Откройте @BotFather в Telegram, отправьте /newbot и скопируйте полученный токен.',
          'Напишите вашему новому боту любое сообщение (/start), чтобы активировать чат.',
          'Узнайте свой Chat ID через @userinfobot (или добавьте бота в группу рекрутеров и введите ID группы).',
        ],
        saveTelegram: 'Сохранить настройки Telegram',
        saved: 'Сохранено в облачной базе',
        categoriesTitle: 'Категории / сферы вакансий',
        citiesTitle: 'Города (Польша и Европа)',
        addItem: 'Добавить',
        nameRu: 'Название (RU)',
        nameUa: 'Название (UA)',
        namePl: 'Название (PL)',
        backupTitle: 'Резервное копирование облачной базы',
        backupDesc: 'Скачайте полную копию вакансий, кандидатов, заметок и справочников в JSON или восстановите базу из файла.',
        exportJson: 'Экспорт резервной копии (JSON)',
        importJson: 'Импорт базы (JSON)',
        resetDemo: 'Сбросить к демо-данным',
        importSuccess: 'База данных успешно импортирована в облако!',
        importError: 'Ошибка формата JSON-файла',
        resetConfirm: 'Перезаписать облачную базу исходными демо-данными?',
      },
    },
  },

  ua: {
    brandTagline: 'Офіційна робота в Польщі та країнах Євросоюзу',
    nav: {
      vacancies: 'Вакансії',
      calculator: 'Калькулятор',
      faq: 'Питання',
      howItWorks: 'Як влаштуватися',
      leaveResume: 'Залишити анкету в базу',
      adminLogin: 'Вхід для рекрутера',
      backToSite: 'На сайт',
    },
    hero: {
      kicker: 'Офіційна робота в Польщі та країнах Євросоюзу',
      title: 'Офіційна робота в Польщі та країнах Євросоюзу з житлом і підтримкою на кожному етапі',
      subtitle:
        'Підбираємо перевірені вакансії на складах, виробництві, у логістиці та сервісі. Безкоштовне оформлення, допомога з документами та супровід вашою мовою.',
      primaryCta: 'Дивитись вакансії',
      secondaryCta: 'Залишити анкету в базу',
      statActive: 'Актуальних вакансій',
      statCities: 'Міст Європи',
      statOfficial: 'Оформлення',
      statOfficialValue: '100% легально',
      statSupport: 'Відповідь рекрутера',
      statSupportValue: 'До 2 годин',
    },
    filters: {
      sectionTitle: 'Актуальні вакансії',
      searchPlaceholder: 'Пошук за посадою, країною, містом або умовами...',
      allCountries: 'Усі країни',
      countryLabel: 'Країна',
      allCities: 'Усі міста',
      allCategories: 'Усі сфери',
      cityLabel: 'Місто',
      categoryLabel: 'Сфера',
      resetFilters: 'Скинути фільтри',
      foundCount: 'Знайдено вакансій',
      emptyTitle: 'За обраними параметрами вакансій поки немає',
      emptyDesc:
        'Заповнюйте анкету та вказуйте місто — надішлю вам усі актуальні вакансії на сьогодні. Якщо потрібні вакансії поблизу Варшави або в іншому регіоні, напишіть про це — скину всі актуальні пропозиції в цьому регіоні.',
      leaveResumeAnyway: 'Залишити анкету в базу',
      audienceLabel: 'Для кого',
      audienceAll: 'Усі',
      audienceMen: 'Чоловіки',
      audienceWomen: 'Жінки',
      audienceCouples: 'Пари',
      showAllVacancies: 'Показати всі вакансії',
      collapseVacancies: 'Згорнути список',
      showingOf: 'Показано {shown} з {total}',
    },
    tags: {
      housing: 'З житлом',
      noExperience: 'Без досвіду',
      forMen: 'Для чоловіків',
      forWomen: 'Для жінок',
      forCouples: 'Для пар',
      urgent: 'Терміново',
    },
    vacancy: {
      apply: 'Відгукнутися',
      share: 'Поділитися',
      calculate: 'Розрахувати',
      copied: 'Посилання та текст вакансії скопійовано',
      details: 'Детальніше',
      fullDescription: 'Опис та умови роботи',
      conditionsTitle: 'Переваги вакансії',
      directContactTitle: 'Швидкий зв’язок із координатором',
      checkAvailabilityNote: 'Напишіть нам, щоб уточнити, чи актуальна ця вакансія.',
      checkAvailabilityShort: 'Напишіть, щоб уточнити, чи актуальна ця вакансія',
      checkAvailabilityPrefill: 'Доброго дня! Підкажіть, будь ласка, чи актуальна ця вакансія:',
      close: 'Закрити',
      archived: 'В архіві',
      active: 'Активна',
    },
    contactsWidget: {
      fabLabel: 'Зв’язатися',
      title: 'Зв’яжіться з Help Work',
      subtitle: 'Зателефонуйте або напишіть у зручний месенджер',
      callNow: 'Зателефонувати',
      leaveForm: 'Залишити анкету',
    },
    calculator: {
      sectionTitle: 'Калькулятор зарплати нетто',
      subtitle: 'Розрахуйте орієнтовний дохід «на руки» в Польщі за місяць з урахуванням годин, пільги PIT-0 до 26 років та житла.',
      hourlyRate: 'Ставка нетто (зл/год)',
      hoursPerMonth: 'Годин на місяць',
      pitZeroToggle: 'Мені до 26 років / статус студента (пільга PIT-0)',
      pitZeroHint: 'Звільнення від податку на дохід додає в середньому +12% до ставки нетто.',
      housingToggle: 'Житло від роботодавця (орієнтовна доплата)',
      housingDeduction: 'Вирахування за житло (зл/міс)',
      housingCustomPlaceholder: 'Своя сума',
      housingDeductedSummary: 'Вирахування за житло',
      ownHousingBonus: 'Власне житло — без вирахування за проживання',
      monthlyNetPln: 'Разом на руки за місяць',
      approxEur: 'Приблизно в EUR',
      approxUah: 'Приблизно в UAH',
      effectiveRate: 'Підсумкова ставка',
      findVacanciesCta: 'Підібрати вакансію',
      calculatingForVacancy: 'Розрахунок за вакансією',
      disclaimer: 'Розрахунок орієнтовний. Точна ставка та умови житла залежать від обраної вакансії й типу договору.',
    },
    faq: {
      sectionTitle: 'Часті питання (FAQ)',
      subtitle: 'Коротко й чесно про документи, договори, аванси та працевлаштування в Польщі.',
      items: [
        {
          q: 'Чим відрізняється Umowa zlecenie від Umowa o pracę?',
          a: 'Umowa zlecenie дає гнучкий графік, більше робочих годин і звільнення від ZUS/податків для студентів до 26 років. Umowa o pracę гарантує оплачувану відпустку та лікарняні — обидва договори повністю офіційні.',
        },
        {
          q: 'Чи можна отримати аванс (zaliczka) до першої зарплати?',
          a: 'Так, на більшості наших вакансій перший аванс доступний вже після 5–7 відпрацьованих змін (зазвичай 300–500 зл на польську картку або готівкою).',
        },
        {
          q: 'Що робити, якщо немає санітарної книжки (Książeczka sanepidowska)?',
          a: 'Не проблема — якщо вакансія потребує санкнижку, координатор запише вас на аналізи в перший день приїзду. Оформлення триває 3–5 робочих днів.',
        },
        {
          q: 'Які документи підходять для офіційної роботи?',
          a: 'Ми працевлаштовуємо за PESEL UKR, картою побиту, робочою візою, біометрією (з оформленням Oświadczenie) та паспортом ЄС. Також допомагаємо з продовженням документів.',
        },
        {
          q: 'Як працює пільга PIT-0 до 26 років?',
          a: 'У Польщі працівники віком до 26 років звільнені від податку PIT (до ліміту 85 528 зл на рік), завдяки чому ставка нетто на руки вища приблизно на 10–12%.',
        },
        {
          q: 'Скільки коштують послуги агентства Help Work для кандидата?',
          a: 'Усі послуги з підбору вакансії, консультації та оформлення на роботу для кандидатів повністю безкоштовні.',
        },
      ],
    },
    ctaBanner: {
      title: 'Не знайшли підходящу вакансію сьогодні?',
      subtitle:
        'Заповнюйте анкету, вказуйте місто — надішлю вам усі актуальні вакансії на сьогодні. Якщо вам потрібні вакансії поблизу Варшави або в іншому регіоні, напишіть про це — скину всі актуальні вакансії в цьому регіоні.',
      button: 'Залишити анкету в базу',
    },
    howItWorks: {
      title: 'Чотири прості кроки до нової роботи',
      step1Title: '01. Обрати вакансію',
      step1Desc: 'Підберіть підходящу пропозицію за містом, ставкою, сферою та умовами житла.',
      step2Title: '02. Зв’язатися або залишити анкету',
      step2Desc: 'Зателефонуйте за номером, напишіть нам або залиште коротку анкету з контактами для зв’язку.',
      step3Title: '03. Пройти консультацію в месенджері',
      step3Desc: 'Рекрутер уточнить графік, документи та відповість на всі питання у Telegram, WhatsApp або Viber.',
      step4Title: '04. Підписати договір',
      step4Desc: 'Оформлюємо офіційний договір (Umowa zlecenie / o pracę) та супроводжуємо під час виходу на роботу.',
    },
    documentsChecklist: {
      title: 'Що потрібно підготувати для оформлення',
      subtitle: 'Підготуйте дані та фото документів заздалегідь — це прискорить оформлення договору та вихід на роботу.',
      items: [
        'ПІБ, вакансію, номер Viber, польський номер телефону, e-mail.',
        'Паспорт (сторінки з даними, візами, штампами в’їзду/виїзду).',
        'Карту побиту (обидві сторони), децизію, PESEL та інші документи, що підтверджують легальність перебування і право на роботу.',
        'SANEPID — якщо вимагається за вакансією.',
      ],
      photoRule: 'Фото документів — чіткі, рівні, без відблисків, пальців і сторонніх предметів!',
      sendHint: 'Надіслати дані та фото документів:',
      copyList: 'Скопіювати список',
      copied: 'Список документів скопійовано',
    },
    footer: {
      rights: 'Офіційна робота в Польщі та країнах Євросоюзу',
      location: 'Польща · Чехія · Литва · Бельгія · Німеччина · Іспанія · Франція',
      leaveResume: 'Залишити анкету в базу',
      adminAccess: 'Адмін-панель (CRM)',
      rodoPolicyLink: 'Політика RODO',
    },
    form: {
      titleApply: 'Відгук на вакансію',
      titleReserve: 'Анкета кандидата в базу',
      reserveHint:
        'Заповнюйте анкету, вказуйте місто — надішлю вам усі актуальні вакансії на сьогодні. Якщо вам потрібні вакансії поблизу Варшави або в іншому регіоні, напишіть про це — скину всі актуальні вакансії в цьому регіоні.',
      selectedVacancy: 'Обрана вакансія',
      fullName: 'Ім’я та прізвище',
      fullNamePlaceholder: 'Наприклад: Олександр Коваленко',
      phone: 'Номер телефону',
      phonePlaceholder: '+48 500 123 456',
      messengers: 'Месенджери для зв’язку',
      telegramUsername: 'Telegram @username',
      telegramPlaceholder: '@username',
      age: 'Вік (повних років)',
      agePlaceholder: 'Наприклад: 31',
      currentCity: 'Місто проживання зараз',
      currentCityPlaceholder: 'Наприклад: Варшава / Київ',
      sphere: 'Цікавий напрямок',
      sphereCustomOption: 'Інше (вказати свій варіант)',
      customSpherePlaceholder: 'Вкажіть бажану професію',
      experience: 'Досвід роботи',
      experiencePlaceholder: 'Де раніше працювали та чим займалися?',
      documentStatus: 'Статус документів у Польщі',
      polishLevel: 'Рівень польської мови',
      sanepid: 'Санітарна книжка (Książeczka sanepidowska)',
      hasDriverLicense: 'Водійські права',
      driverCategories: 'Категорії прав',
      hasOwnCar: 'Є власний автомобіль',
      needsHousing: 'Чи потрібне житло від роботодавця?',
      yes: 'Так',
      no: 'Ні',
      comment: 'Коментар',
      commentPlaceholder:
        'Вкажіть потрібний регіон (наприклад: поблизу Варшави), коли готові розпочати, побажання щодо графіка...',
      rodoText:
        'Я надаю згоду на обробку моїх персональних даних з метою підбору персоналу згідно з регламентом RODO (GDPR).',
      readRodo: 'Читати політику конфіденційності (RODO)',
      submit: 'Надіслати анкету',
      submitting: 'Надсилаємо...',
      requiredError: 'Будь ласка, заповніть обов’язкові поля',
      phoneError: 'Вкажіть коректний номер телефону (мінімум 9 цифр)',
      rodoError: 'Необхідно підтвердити згоду на обробку даних (RODO)',
      successTitle: 'Анкету успішно надіслано!',
      successSubtitle:
        'Дякуємо за звернення! Наш координатор вже отримав вашу заявку і зв’яжеться з вами найближчим часом.',
      successClose: 'Повернутися до вакансій',
    },
    documentStatuses: {
      pesel_ukr: 'PESEL UKR',
      karta_pobytu: 'Карта побиту',
      work_visa: 'Робоча віза',
      biometrics: 'Біометрія / Безвіз',
      eu_citizen: 'Громадянство ЄС',
      other: 'Інше',
    },
    documentExpiryTypes: {
      work_visa: 'Робоча віза',
      karta_pobytu: 'Карта побиту',
      biometrics: 'Біометрія / Безвіз',
      pesel_ukr: 'PESEL UKR',
      work_permit: 'Освядчення / Зезволення',
      other: 'Інший документ',
    },
    polishLevels: {
      none: 'Не знаю',
      basic: 'Базовий / Розумію',
      conversational: 'Розмовний',
      fluent: 'Вільний',
    },
    sanepidStatuses: {
      has: 'Є',
      no: 'Немає',
      willing: 'Готовий(а) зробити',
    },
    driverCategories: {
      B: 'B',
      C: 'C',
      'C+E': 'C+E',
      D: 'D',
      UDT: 'UDT / навантажувач',
    },
    candidateStatuses: {
      new: 'Новий',
      in_progress: 'У роботі',
      reserve: 'Резерв',
      employed: 'Працевлаштований',
      rejected: 'Відмова',
    },
    contactChannels: {
      phone: 'Дзвінок',
      telegram: 'Telegram',
      whatsapp: 'WhatsApp',
      viber: 'Viber',
      note: 'Нотатка',
    },
    admin: {
      panelTitle: 'Help Work CRM',
      loginTitle: 'Вхід у хмарну CRM',
      loginSubtitle: 'Авторизація через Google для керування вакансіями, контактами та базою кандидатів у Firebase',
      googleLoginButton: 'Увійти через Google',
      signingIn: 'Виконується вхід...',
      accessDeniedTitle: 'Доступ обмежено',
      accessDeniedDesc: 'У цього акаунта немає прав для входу в CRM-систему. Розділ доступний лише авторизованим адміністраторам.',
      switchAccount: 'Змінити акаунт Google',
      cloudConnected: 'Firebase Cloud синхронізовано',
      logout: 'Вийти',
      tabs: {
        dashboard: 'Дашборд',
        vacancies: 'Вакансії',
        candidates: 'Кандидати (CRM)',
        payouts: 'Виплати',
        settings: 'Налаштування',
      },
      dashboard: {
        activeVacancies: 'Активних вакансій',
        totalCandidates: 'Кандидатів у базі',
        newToday: 'Нових за сьогодні',
        expiringDocs: 'Закінчуються документи',
        statusBreakdown: 'Розподіл за статусами',
        reminderTitle: 'Терміни документів (Нагадування)',
        reminderSubtitle: 'Кандидати, у яких термін візи, карти побиту або дозволу закінчується протягом 30 днів або вже сплив',
        reminderEmpty: 'Усі документи в порядку — термінових продовжень у найближчі 30 днів немає.',
        upcomingCallsTitle: 'Заплановані дзвінки',
        upcomingCallsEmpty: 'Немає запланованих дзвінків — вкажіть дату наступного контакту в картці кандидата.',
        openCard: 'Відкрити картку',
        daysLeft: 'Залишилось {n} дн.',
        expiredDays: 'Прострочено на {n} дн.',
        expiresToday: 'Закінчується сьогодні!',
        recentCandidates: 'Останні заявки',
      },
      vacanciesTab: {
        addNew: 'Додати вакансію',
        editVacancy: 'Редагувати вакансію',
        createVacancy: 'Нова вакансія',
        allStatuses: 'Усі статуси',
        searchPlaceholder: 'Пошук вакансії...',
        duplicate: 'Дублювати',
        archive: 'В архів',
        restore: 'Опублікувати',
        delete: 'Видалити',
        confirmDelete: 'Видалити цю вакансію назавжди?',
        createPost: 'Створити пост (FB / TG)',
        copyDirectLink: 'Посилання',
        linkCopied: 'Пряме посилання на вакансію скопійовано!',
        singleLangMode: 'Єдиний опис',
        multiLangMode: 'Переклади UA / PL / RU',
        titleLabel: 'Назва вакансії',
        cityLabel: 'Місто',
        categoryLabel: 'Категорія / сфера',
        salaryLabel: 'Зарплата (наприклад: 28–32 зл/год нетто)',
        tagsLabel: 'Теги умов',
        shortDescLabel: 'Короткий опис (для картки)',
        fullDescLabel: 'Повний опис (умови, графік, вимоги)',
        statusLabel: 'Статус публікації',
        save: 'Зберегти',
        cancel: 'Скасувати',
        postModalTitle: 'Генератор поста для соцмереж',
        postFormatFb: 'Facebook група',
        postFormatTg: 'Telegram канал',
        postLangLabel: 'Мова поста',
        copyPost: 'Скопіювати пост',
        postCopied: 'Пост скопійовано до буфера обміну!',
      },
      candidatesTab: {
        viewList: 'Список',
        viewKanban: 'Канбан-воронка',
        dragHint: 'Перетягуйте картки між колонками, щоб оновити етап кандидата у хмарній CRM.',
        searchPlaceholder: 'Пошук за ім’ям, телефоном або досвідом...',
        allSpheres: 'Усі сфери',
        allCities: 'Усі міста',
        allDocs: 'Усі документи',
        allPolish: 'Будь-яка польська',
        allSanepid: 'Санкнижка: будь-яка',
        allDrivers: 'Права: будь-які',
        allHousing: 'Житло: будь-яке',
        allVacancies: 'Усі вакансії',
        allStatuses: 'Усі статуси',
        expiringOnly: 'Скоро закінчуються документи',
        exportCsv: 'Експорт CSV (Excel)',
        resetFilters: 'Скинути',
        countLabel: 'Показано кандидатів',
        emptyState: 'За обраними фільтрами кандидатів не знайдено.',
        generalBase: 'Анкета в базу (загальна)',
        recruiterNotes: 'Нотатки рекрутера (видно лише в адмінці)',
        recruiterNotesPlaceholder: 'Результати дзвінка, домовленості, дата виходу...',
        docExpirySection: 'Облік терміну дії документів',
        docExpiryDate: 'Термін дії до',
        docExpiryType: 'Тип документа',
        nextCallSection: 'Наступний дзвінок / контакт',
        nextCallDate: 'Дата наступного контакту',
        contactHistoryTitle: 'Історія контактів',
        contactHistoryEmpty: 'Історія контактів порожня — додайте запис після дзвінка або листування.',
        addLogPlaceholder: 'Про що домовилися з кандидатом?...',
        addLogButton: 'Додати в історію',
        quickContact: 'Швидкий зв’язок',
        call: 'Зателефонувати',
        saveChanges: 'Зберегти зміни',
        savedToast: 'Картку кандидата оновлено',
        deleteCandidate: 'Видалити анкету',
        confirmDelete: 'Видалити анкету цього кандидата?',
        renewalSoon: 'Скоро продовження: залишилось {n} дн.',
        urgentExpiry: 'Терміново: залишилось {n} дн.',
        expiredLabel: 'Прострочено на {n} дн.',
        ageYears: 'років',
        ownCarYes: 'Є власне авто',
        housingNeeded: 'Потрібне житло',
        housingNotNeeded: 'Своє житло',
        experienceLabel: 'Досвід роботи',
        commentLabel: 'Коментар кандидата',
        appliedFor: 'Відгук на',
        submittedAt: 'Дата заявки',
      },
      settingsTab: {
        contactsTitle: 'Прямі контакти агентства на сайті',
        contactsSubtitle: 'Відображаються у кроці №2, у картках вакансій, підвалі та кнопці швидкого зв’язку для всіх кандидатів',
        agencyPhone: 'Телефон для дзвінків',
        agencyTelegram: 'Telegram (@username або посилання)',
        agencyWhatsapp: 'Номер WhatsApp',
        agencyViber: 'Номер Viber',
        workingHoursRu: 'Графік роботи (RU)',
        workingHoursUa: 'Графік роботи (UA)',
        workingHoursPl: 'Графік роботи (PL)',
        saveContacts: 'Зберегти контакти',
        telegramTitle: 'Інтеграція з Telegram-ботом',
        telegramSubtitle: 'Зберігається у захищеному розділі Firebase та надсилає сповіщення про заявки в чат рекрутерів',
        botToken: 'Telegram Bot Token',
        chatId: 'Telegram Chat ID',
        enableNotifications: 'Увімкнути автоматичні сповіщення',
        sendTest: 'Надіслати тестове сповіщення',
        sendingTest: 'Надсилання...',
        testSuccess: 'Тестове сповіщення успішно надіслано у Telegram!',
        testFailed: 'Не вдалося надіслати. Перевірте Bot Token, Chat ID та почніть діалог із ботом.',
        botGuideTitle: 'Як підключити бота за 1 хвилину:',
        botGuideSteps: [
          'Відкрийте @BotFather у Telegram, надішліть /newbot і скопіюйте отриманий токен.',
          'Напишіть вашому новому боту будь-яке повідомлення (/start), щоб активувати чат.',
          'Дізнайтесь свій Chat ID через @userinfobot (або додайте бота в групу рекрутерів і введіть ID групи).',
        ],
        saveTelegram: 'Зберегти налаштування Telegram',
        saved: 'Збережено у хмарній базі',
        categoriesTitle: 'Категорії / сфери вакансій',
        citiesTitle: 'Міста (Польща та Європа)',
        addItem: 'Додати',
        nameRu: 'Назва (RU)',
        nameUa: 'Назва (UA)',
        namePl: 'Назва (PL)',
        backupTitle: 'Резервне копіювання хмарної бази',
        backupDesc: 'Завантажте повну копію вакансій, кандидатів, нотаток і довідників у JSON або відновіть базу з файлу.',
        exportJson: 'Експорт резервної копії (JSON)',
        importJson: 'Імпорт бази (JSON)',
        resetDemo: 'Скинути до демо-даних',
        importSuccess: 'Базу даних успішно імпортовано у хмару!',
        importError: 'Помилка формату JSON-файлу',
        resetConfirm: 'Перезаписати хмарну базу початковими демо-даними?',
      },
    },
  },

  pl: {
    brandTagline: 'Oficjalna praca w Polsce i krajach Unii Europejskiej',
    nav: {
      vacancies: 'Oferty pracy',
      calculator: 'Kalkulator',
      faq: 'FAQ',
      howItWorks: 'Jak zacząć',
      leaveResume: 'Zostaw zgłoszenie w bazie',
      adminLogin: 'Panel rekrutera',
      backToSite: 'Wróć na stronę',
    },
    hero: {
      kicker: 'Oficjalna praca w Polsce i krajach Unii Europejskiej',
      title: 'Oficjalna praca w Polsce i krajach Unii Europejskiej z zakwaterowaniem i pełnym wsparciem',
      subtitle:
        'Dobieramy sprawdzone oferty w magazynach, produkcji, logistyce i usługach. Bezpłatna rekrutacja, legalizacja pobytu i opieka koordynatora w Twoim języku.',
      primaryCta: 'Przeglądaj oferty',
      secondaryCta: 'Zostaw zgłoszenie w bazie',
      statActive: 'Aktywnych ofert',
      statCities: 'Miast w Europie',
      statOfficial: 'Zatrudnienie',
      statOfficialValue: '100% legalne',
      statSupport: 'Kontakt rekrutera',
      statSupportValue: 'Do 2 godzin',
    },
    filters: {
      sectionTitle: 'Aktualne oferty pracy',
      searchPlaceholder: 'Szukaj stanowiska, kraju, miasta lub warunków...',
      allCountries: 'Wszystkie kraje',
      countryLabel: 'Kraj',
      allCities: 'Wszystkie miasta',
      allCategories: 'Wszystkie branże',
      cityLabel: 'Miasto',
      categoryLabel: 'Branża',
      resetFilters: 'Wyczyść filtry',
      foundCount: 'Znaleziono ofert',
      emptyTitle: 'Brak ofert spełniających wybrane kryteria',
      emptyDesc:
        'Wypełnij ankietę i podaj miasto — wyślę Ci wszystkie aktualne oferty pracy na dziś. Jeśli szukasz pracy w okolicach Warszawy lub w innym regionie, napisz o tym — prześlę wszystkie aktualne oferty w tym regionie.',
      leaveResumeAnyway: 'Zostaw zgłoszenie w bazie',
      audienceLabel: 'Dla kogo',
      audienceAll: 'Wszyscy',
      audienceMen: 'Mężczyźni',
      audienceWomen: 'Kobiety',
      audienceCouples: 'Pary',
      showAllVacancies: 'Pokaż wszystkie oferty',
      collapseVacancies: 'Zwiń listę',
      showingOf: 'Pokazano {shown} z {total}',
    },
    tags: {
      housing: 'Zakwaterowanie',
      noExperience: 'Bez doświadczenia',
      forMen: 'Dla mężczyzn',
      forWomen: 'Dla kobiet',
      forCouples: 'Dla par',
      urgent: 'Pilne',
    },
    vacancy: {
      apply: 'Aplikuj',
      share: 'Udostępnij',
      calculate: 'Oblicz',
      copied: 'Skopiowano link i treść oferty',
      details: 'Szczegóły',
      fullDescription: 'Opis stanowiska i warunki',
      conditionsTitle: 'Atuty oferty',
      directContactTitle: 'Szybki kontakt z koordynatorem',
      checkAvailabilityNote: 'Napisz do nas, aby upewnić się, czy ta oferta jest aktualna.',
      checkAvailabilityShort: 'Napisz, aby sprawdzić, czy ta oferta jest aktualna',
      checkAvailabilityPrefill: 'Dzień dobry! Proszę o informację, czy ta oferta jest nadal aktualna:',
      close: 'Zamknij',
      archived: 'Zarchiwizowana',
      active: 'Aktywna',
    },
    contactsWidget: {
      fabLabel: 'Kontakt',
      title: 'Skontaktuj się z Help Work',
      subtitle: 'Zadzwoń lub napisz na wybrany komunikator',
      callNow: 'Zadzwoń',
      leaveForm: 'Zostaw ankietę',
    },
    calculator: {
      sectionTitle: 'Kalkulator wynagrodzenia netto',
      subtitle: 'Oblicz szacunkowe miesięczne zarobki na rękę w Polsce z uwzględnieniem godzin, ulgi PIT-0 do 26 lat oraz mieszkania.',
      hourlyRate: 'Stawka netto (zł/h)',
      hoursPerMonth: 'Godzin w miesiącu',
      pitZeroToggle: 'Wiek poniżej 26 lat / status studenta (ulga PIT-0)',
      pitZeroHint: 'Zwolnienie z podatku dochodowego podnosi stawkę netto średnio o +12%.',
      housingToggle: 'Zakwaterowanie od pracodawcy (orientacyjna dopłata)',
      housingDeduction: 'Dopłata za mieszkanie (zł/mies.)',
      housingCustomPlaceholder: 'Własna kwota',
      housingDeductedSummary: 'Potrącenie za mieszkanie',
      ownHousingBonus: 'Własne mieszkanie — brak potrącenia',
      monthlyNetPln: 'Szacunkowo na rękę miesięcznie',
      approxEur: 'Około w EUR',
      approxUah: 'Około w UAH',
      effectiveRate: 'Stawka efektywna',
      findVacanciesCta: 'Znajdź ofertę',
      calculatingForVacancy: 'Wyliczenie dla oferty',
      disclaimer: 'Wyliczenie ma charakter orientacyjny. Dokładna stawka zależy od wybranej oferty i formy umowy.',
    },
    faq: {
      sectionTitle: 'Najczęstsze pytania (FAQ)',
      subtitle: 'Krótko i konkretnie o umowach, zaliczkach, dokumentach i legalnym zatrudnieniu w Polsce.',
      items: [
        {
          q: 'Czym różni się Umowa zlecenie od Umowy o pracę?',
          a: 'Umowa zlecenie oferuje elastyczny grafik, większą liczbę godzin oraz zwolnienie ze składek dla studentów do 26 lat. Umowa o pracę zapewnia płatny urlop i L4 — obie formy są w 100% legalne.',
        },
        {
          q: 'Czy można otrzymać zaliczkę przed pierwszą wypłatą?',
          a: 'Tak, w większości ofert pierwsza zaliczka (zwykle 300–500 zł) dostępna jest już po 5–7 przepracowanych zmianach.',
        },
        {
          q: 'Co jeśli nie mam książeczki sanepidowskiej?',
          a: 'Żaden problem — jeśli stanowisko jej wymaga, koordynator umówi badania pierwszego dnia po przyjeździe. Wyrobienie trwa 3–5 dni roboczych.',
        },
        {
          q: 'Jakie dokumenty uprawniają do legalnej pracy?',
          a: 'Zatrudniamy na podstawie PESEL UKR, karty pobytu, wizy pracowniczej, ruchu bezwizowego (z oświadczeniem) oraz paszportu UE.',
        },
        {
          q: 'Jak działa ulga PIT-0 dla osób do 26. roku życia?',
          a: 'Osoby poniżej 26 lat są w Polsce zwolnione z podatku PIT do limitu 85 528 zł rocznie, co zwiększa stawkę na rękę o ok. 10–12%.',
        },
        {
          q: 'Czy usługi agencji Help Work są płatne dla kandydatów?',
          a: 'Nie, rekrutacja, konsultacje oraz pomoc w formalnościach są dla kandydatów całkowicie bezpłatne.',
        },
      ],
    },
    ctaBanner: {
      title: 'Nie znalazłeś dzisiaj idealnej oferty?',
      subtitle:
        'Wypełnij ankietę i podaj miasto — wyślę Ci wszystkie aktualne oferty na dziś. Jeśli potrzebujesz ofert w okolicach Warszawy lub w innym regionie, napisz o tym — prześlę wszystkie aktualne propozycje w tym regionie.',
      button: 'Zostaw zgłoszenie w bazie',
    },
    howItWorks: {
      title: 'Cztery proste kroki do nowej pracy',
      step1Title: '01. Wybierz ofertę',
      step1Desc: 'Dobierz odpowiednie stanowisko według miasta, stawki, branży i warunków zakwaterowania.',
      step2Title: '02. Zadzwoń, napisz lub zostaw ankietę',
      step2Desc: 'Skontaktuj się telefonicznie, napisz wiadomość lub zostaw krótką ankietę z danymi do kontaktu.',
      step3Title: '03. Przejdź konsultację na komunikatorze',
      step3Desc: 'Rekruter ustali grafik, dokumenty i odpowie na pytania w Telegram, WhatsApp lub Viber.',
      step4Title: '04. Podpisz umowę',
      step4Desc: 'Podpisujemy legalną umowę (Umowa zlecenie / o pracę) i wspieramy Cię od pierwszego dnia pracy.',
    },
    documentsChecklist: {
      title: 'Co przygotować do rejestracji i umowy',
      subtitle: 'Przygotuj dane i zdjęcia dokumentów wcześniej — to przyspieszy podpisanie umowy i start w pracy.',
      items: [
        'Imię i nazwisko, nazwę oferty, numer Viber, polski numer telefonu, e-mail.',
        'Paszport (strony z danymi, wizami, pieczątkami wjazdu/wyjazdu).',
        'Kartę pobytu (obie strony), decyzję, PESEL oraz inne dokumenty potwierdzające legalny pobyt i prawo do pracy.',
        'Książeczkę SANEPID — jeśli jest wymagana na danym stanowisku.',
      ],
      photoRule: 'Zdjęcia dokumentów — wyraźne, równe, bez odblasków, palców i zbędnych przedmiotów!',
      sendHint: 'Wyślij dane i zdjęcia dokumentów:',
      copyList: 'Kopiuj listę',
      copied: 'Skopiowano listę dokumentów',
    },
    footer: {
      rights: 'Oficjalna praca w Polsce i krajach Unii Europejskiej',
      location: 'Polska · Czechy · Litwa · Belgia · Niemcy · Hiszpania · Francja',
      leaveResume: 'Zostaw zgłoszenie w bazie',
      adminAccess: 'Panel admina (CRM)',
      rodoPolicyLink: 'Polityka RODO',
    },
    form: {
      titleApply: 'Aplikacja na ofertę',
      titleReserve: 'Zgłoszenie kandydata do bazy',
      reserveHint:
        'Wypełnij ankietę i podaj miasto — wyślę Ci wszystkie aktualne oferty na dziś. Jeśli potrzebujesz ofert w okolicach Warszawy lub w innym regionie, napisz o tym — prześlę wszystkie aktualne propozycje w tym regionie.',
      selectedVacancy: 'Wybrana oferta',
      fullName: 'Imię i nazwisko',
      fullNamePlaceholder: 'Np. Aleksander Kowalenko',
      phone: 'Numer telefonu',
      phonePlaceholder: '+48 500 123 456',
      messengers: 'Preferowane komunikatory',
      telegramUsername: 'Telegram @username',
      telegramPlaceholder: '@username',
      age: 'Wiek (pełne lata)',
      agePlaceholder: 'Np. 31',
      currentCity: 'Obecne miasto zamieszkania',
      currentCityPlaceholder: 'Np. Warszawa / Kraków',
      sphere: 'Interesująca branża',
      sphereCustomOption: 'Inna (wpisz własną)',
      customSpherePlaceholder: 'Wpisz poszukiwane stanowisko',
      experience: 'Doświadczenie zawodowe',
      experiencePlaceholder: 'Gdzie wcześniej pracowałeś i czym się zajmowałeś?',
      documentStatus: 'Status dokumentów w Polsce',
      polishLevel: 'Poziom języka polskiego',
      sanepid: 'Książeczka sanepidowska',
      hasDriverLicense: 'Prawo jazdy',
      driverCategories: 'Kategorie prawa jazdy',
      hasOwnCar: 'Posiadam własny samochód',
      needsHousing: 'Czy potrzebujesz zakwaterowania?',
      yes: 'Tak',
      no: 'Nie',
      comment: 'Komentarz',
      commentPlaceholder:
        'Podaj interesujący region (np. okolice Warszawy), kiedy możesz zacząć, preferowany grafik...',
      rodoText:
        'Wyrażam zgodę na przetwarzanie moich danych osobowych na potrzeby procesu rekrutacji zgodnie z rozporządzeniem RODO (GDPR).',
      readRodo: 'Czytaj politykę prywatności (RODO)',
      submit: 'Wyślij zgłoszenie',
      submitting: 'Wysyłanie...',
      requiredError: 'Proszę wypełnić wymagane pola',
      phoneError: 'Podaj poprawny numer telefonu (minimum 9 cyfr)',
      rodoError: 'Wymagana jest zgoda na przetwarzanie danych (RODO)',
      successTitle: 'Zgłoszenie zostało wysłane!',
      successSubtitle:
        'Dziękujemy za kontakt! Nasz koordynator otrzymał Twoją ankietę i odezwie się wkrótce.',
      successClose: 'Wróć do ofert',
    },
    documentStatuses: {
      pesel_ukr: 'PESEL UKR',
      karta_pobytu: 'Karta pobytu',
      work_visa: 'Wiza pracownicza',
      biometrics: 'Biometria / Ruch bezwizowy',
      eu_citizen: 'Obywatelstwo UE',
      other: 'Inne',
    },
    documentExpiryTypes: {
      work_visa: 'Wiza pracownicza',
      karta_pobytu: 'Karta pobytu',
      biometrics: 'Biometria / Bezwiz',
      pesel_ukr: 'PESEL UKR',
      work_permit: 'Oświadczenie / Zezwolenie',
      other: 'Inny dokument',
    },
    polishLevels: {
      none: 'Nie znam',
      basic: 'Podstawowy / Rozumiem',
      conversational: 'Komunikatywny',
      fluent: 'Biegły',
    },
    sanepidStatuses: {
      has: 'Posiadam',
      no: 'Brak',
      willing: 'Gotowy(a) wyrobić',
    },
    driverCategories: {
      B: 'B',
      C: 'C',
      'C+E': 'C+E',
      D: 'D',
      UDT: 'UDT / wózek widłowy',
    },
    candidateStatuses: {
      new: 'Nowy',
      in_progress: 'W trakcie',
      reserve: 'Rezerwa',
      employed: 'Zatrudniony',
      rejected: 'Odrzucony',
    },
    contactChannels: {
      phone: 'Telefon',
      telegram: 'Telegram',
      whatsapp: 'WhatsApp',
      viber: 'Viber',
      note: 'Notatka',
    },
    admin: {
      panelTitle: 'Help Work CRM',
      loginTitle: 'Logowanie do CRM w chmurze',
      loginSubtitle: 'Zaloguj się przez Google, aby zarządzać ofertami, kontaktami i bazą kandydatów w Firebase',
      googleLoginButton: 'Zaloguj przez Google',
      signingIn: 'Logowanie...',
      accessDeniedTitle: 'Dostęp ograniczony',
      accessDeniedDesc: 'To konto nie ma uprawnień dostępu do systemu CRM. Sekcja jest dostępna wyłącznie dla uprawnionych administratorów.',
      switchAccount: 'Zmień konto Google',
      cloudConnected: 'Firebase Cloud zsynchronizowany',
      logout: 'Wyloguj',
      tabs: {
        dashboard: 'Pulpit',
        vacancies: 'Oferty pracy',
        candidates: 'Kandydaci (CRM)',
        payouts: 'Rozliczenia',
        settings: 'Ustawienia',
      },
      dashboard: {
        activeVacancies: 'Aktywnych ofert',
        totalCandidates: 'Kandydatów w bazie',
        newToday: 'Nowych dzisiaj',
        expiringDocs: 'Wygasające dokumenty',
        statusBreakdown: 'Podział według statusu',
        reminderTitle: 'Terminy dokumentów (Przypomnienia)',
        reminderSubtitle: 'Kandydaci, których wiza, karta pobytu lub zezwolenie wygasa w ciągu 30 dni lub już wygasło',
        reminderEmpty: 'Wszystkie dokumenty są aktualne — brak pilnych przedłużeń w ciągu 30 dni.',
        upcomingCallsTitle: 'Zaplanowane rozmowy',
        upcomingCallsEmpty: 'Brak zaplanowanych rozmów — ustaw datę kolejnego kontaktu w karcie kandydata.',
        openCard: 'Otwórz kartę',
        daysLeft: 'Zostało {n} dni',
        expiredDays: 'Po terminie: {n} dni',
        expiresToday: 'Wygasa dzisiaj!',
        recentCandidates: 'Ostatnie zgłoszenia',
      },
      vacanciesTab: {
        addNew: 'Dodaj ofertę',
        editVacancy: 'Edytuj ofertę',
        createVacancy: 'Nowa oferta',
        allStatuses: 'Wszystkie statusy',
        searchPlaceholder: 'Szukaj oferty...',
        duplicate: 'Duplikuj',
        archive: 'Archiwizuj',
        restore: 'Opublikuj',
        delete: 'Usuń',
        confirmDelete: 'Czy na pewno usunąć tę ofertę?',
        createPost: 'Generuj post (FB / TG)',
        copyDirectLink: 'Link',
        linkCopied: 'Bezpośredni link do oferty skopiowany!',
        singleLangMode: 'Jeden opis',
        multiLangMode: 'Tłumaczenia UA / PL / RU',
        titleLabel: 'Nazwa stanowiska',
        cityLabel: 'Miasto',
        categoryLabel: 'Branża / kategoria',
        salaryLabel: 'Stawka (np. 28–32 zł/h netto)',
        tagsLabel: 'Tagi warunków',
        shortDescLabel: 'Krótki opis (na kartę)',
        fullDescLabel: 'Pełny opis (warunki, grafik, wymagania)',
        statusLabel: 'Status publikacji',
        save: 'Zapisz',
        cancel: 'Anuluj',
        postModalTitle: 'Generator posta do social media',
        postFormatFb: 'Grupa Facebook',
        postFormatTg: 'Kanał Telegram',
        postLangLabel: 'Język posta',
        copyPost: 'Skopiuj post',
        postCopied: 'Post skopiowany do schowka!',
      },
      candidatesTab: {
        viewList: 'Lista',
        viewKanban: 'Tablica Kanban',
        dragHint: 'Przeciągaj karty między kolumnami, aby zmieniać etap kandydata w CRM.',
        searchPlaceholder: 'Szukaj po nazwisku, telefonie lub doświadczeniu...',
        allSpheres: 'Wszystkie branże',
        allCities: 'Wszystkie miasta',
        allDocs: 'Wszystkie dokumenty',
        allPolish: 'Dowolny polski',
        allSanepid: 'Sanepid: dowolny',
        allDrivers: 'Prawo jazdy: dowolne',
        allHousing: 'Mieszkanie: dowolne',
        allVacancies: 'Wszystkie oferty',
        allStatuses: 'Wszystkie statusy',
        expiringOnly: 'Wkrótce wygasają dokumenty',
        exportCsv: 'Eksport CSV (Excel)',
        resetFilters: 'Wyczyść',
        countLabel: 'Wyświetlono kandydatów',
        emptyState: 'Brak kandydatów pasujących do filtrów.',
        generalBase: 'Zgłoszenie ogólne do bazy',
        recruiterNotes: 'Notatki rekrutera (widoczne tylko w CRM)',
        recruiterNotesPlaceholder: 'Ustalenia z rozmowy, planowany termin startu...',
        docExpirySection: 'Kontrola ważności dokumentów',
        docExpiryDate: 'Ważność dokumentu do',
        docExpiryType: 'Rodzaj dokumentu',
        nextCallSection: 'Następny telefon / kontakt',
        nextCallDate: 'Data następnego kontaktu',
        contactHistoryTitle: 'Historia kontaktów',
        contactHistoryEmpty: 'Brak wpisów — dodaj notatkę po rozmowie lub wiadomości.',
        addLogPlaceholder: 'Co ustalono z kandydatem?...',
        addLogButton: 'Dodaj wpis',
        quickContact: 'Szybki kontakt',
        call: 'Zadzwoń',
        saveChanges: 'Zapisz zmiany',
        savedToast: 'Karta kandydata zaktualizowana',
        deleteCandidate: 'Usuń zgłoszenie',
        confirmDelete: 'Usunąć ankietę tego kandydata?',
        renewalSoon: 'Wkrótce przedłużenie: zostało {n} dni',
        urgentExpiry: 'Pilne: zostało {n} dni',
        expiredLabel: 'Po terminie o {n} dni',
        ageYears: 'lat',
        ownCarYes: 'Własne auto',
        housingNeeded: 'Potrzebuje mieszkania',
        housingNotNeeded: 'Własne mieszkanie',
        experienceLabel: 'Doświadczenie',
        commentLabel: 'Komentarz kandydata',
        appliedFor: 'Aplikacja na',
        submittedAt: 'Data zgłoszenia',
      },
      settingsTab: {
        contactsTitle: 'Bezpośrednie kontakty agencji na stronie',
        contactsSubtitle: 'Widoczne w kroku nr 2, w kartach ofert, stopce i przycisku szybkiego kontaktu dla wszystkich kandydatów',
        agencyPhone: 'Telefon kontaktowy',
        agencyTelegram: 'Telegram (@username lub link)',
        agencyWhatsapp: 'Numer WhatsApp',
        agencyViber: 'Numer Viber',
        workingHoursRu: 'Godziny pracy (RU)',
        workingHoursUa: 'Godziny pracy (UA)',
        workingHoursPl: 'Godziny pracy (PL)',
        saveContacts: 'Zapisz kontakty',
        telegramTitle: 'Integracja z botem Telegram',
        telegramSubtitle: 'Przechowywana w bezpiecznej kolekcji Firebase — wysyła powiadomienia o zgłoszeniach na czat rekruterów',
        botToken: 'Telegram Bot Token',
        chatId: 'Telegram Chat ID',
        enableNotifications: 'Włącz automatyczne powiadomienia',
        sendTest: 'Wyślij testowe powiadomienie',
        sendingTest: 'Wysyłanie...',
        testSuccess: 'Testowa wiadomość została wysłana na Telegram!',
        testFailed: 'Nie udało się wysłać. Sprawdź Bot Token, Chat ID i uruchom czat z botem.',
        botGuideTitle: 'Jak podłączyć bota w 1 minutę:',
        botGuideSteps: [
          'Otwórz @BotFather w Telegramie, wyślij /newbot i skopiuj otrzymany token.',
          'Napisz do swojego nowego bota dowolną wiadomość (/start), aby aktywować czat.',
          'Sprawdź swój Chat ID przez @userinfobot (lub dodaj bota do grupy rekruterów i wpisz ID grupy).',
        ],
        saveTelegram: 'Zapisz ustawienia Telegram',
        saved: 'Zapisano w chmurze Firebase',
        categoriesTitle: 'Kategorie / branże ofert',
        citiesTitle: 'Miasta (Polska i Europa)',
        addItem: 'Dodaj',
        nameRu: 'Nazwa (RU)',
        nameUa: 'Nazwa (UA)',
        namePl: 'Nazwa (PL)',
        backupTitle: 'Kopia zapasowa bazy w chmurze',
        backupDesc: 'Pobierz pełną kopię ofert, kandydatów, notatek i słowników w JSON lub przywróć z pliku.',
        exportJson: 'Eksport kopii zapasowej (JSON)',
        importJson: 'Import bazy (JSON)',
        resetDemo: 'Przywróć dane demo',
        importSuccess: 'Baza danych została zaimportowana do chmury!',
        importError: 'Nieprawidłowy format pliku JSON',
        resetConfirm: 'Nadpisać bazę w chmurze początkowymi danymi demo?',
      },
    },
  },
};
