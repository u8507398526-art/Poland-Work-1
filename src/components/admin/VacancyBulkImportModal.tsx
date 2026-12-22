import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  Archive,
  Building2,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Eye,
  FileSpreadsheet,
  Link2,
  Loader2,
  Lock,
  MapPin,
  Pencil,
  RefreshCw,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Stethoscope,
  Upload,
  Users,
  X,
} from 'lucide-react';
import {
  auth,
  clearGoogleSheetsAccessToken,
  getGoogleSheetsAccessToken,
  getGoogleSheetsTokenEmail,
  requestGoogleSheetsAccessToken,
} from '../../firebase';
import { pickLocalized, translations } from '../../i18n/translations';
import {
  extractGoogleSpreadsheetTarget,
  fetchGoogleSpreadsheetTabs,
  GoogleSheetsReadError,
  GoogleSpreadsheetReadResult,
} from '../../services/googleSheetsService';
import {
  Category,
  CitizenshipCode,
  City,
  CountryCode,
  Language,
  Vacancy,
  VacancyPrivateNote,
  VacancyStatus,
} from '../../types';
import {
  CITIZENSHIP_OPTIONS,
  formatAcceptedCitizenships,
} from '../../utils/citizenship';
import { formatDayMonth } from '../../utils/dateUtils';
import { getCountryByCode } from '../../services/storageService';
import {
  buildLocalizedSalary,
  ColumnMappingKey,
  ColumnMappingOverride,
  detectCountryForSheet,
  detectSheetColumns,
  mapMatrixToImportedVacancies,
  ParsedImportedVacancy,
  readSpreadsheetSheets,
  SpreadsheetSheet,
} from '../../utils/vacancyTableImporter';
import { GoogleConnectButton } from '../GoogleConnectButton';

export const GOOGLE_SHEET_URL_STORAGE_KEY = 'helpwork_google_sheet_sync_url_v1';

interface VacancyBulkImportModalProps {
  isOpen: boolean;
  lang: Language;
  cities: City[];
  categories: Category[];
  existingVacancies: Vacancy[];
  vacancyNotes?: Record<string, VacancyPrivateNote>;
  autoSyncSavedSheet?: boolean;
  onSavedSheetUrlChange?: (url: string) => void;
  onClose: () => void;
  onSaveCities: (cities: City[]) => Promise<void> | void;
  onSaveVacancy: (
    vacancy: Vacancy,
    privateNote?: {
      factoryName: string;
      note: string;
      maxAgeLimit?: number | null;
      agencyName?: string;
    },
    options?: { silent?: boolean }
  ) => Promise<void> | void;
  onArchiveVacancy?: (vacancyId: string) => Promise<void> | void;
  onShowToast: (msg: string) => void;
}

const MAX_FIRESTORE_CITIES = 60;

function readSavedGoogleSheetUrl(): string {
  try {
    return (window.localStorage.getItem(GOOGLE_SHEET_URL_STORAGE_KEY) || '').trim();
  } catch {
    return '';
  }
}

export function VacancyBulkImportModal({
  isOpen,
  lang,
  cities,
  categories,
  existingVacancies,
  vacancyNotes = {},
  autoSyncSavedSheet = false,
  onSavedSheetUrlChange,
  onClose,
  onSaveCities,
  onSaveVacancy,
  onArchiveVacancy,
  onShowToast,
}: VacancyBulkImportModalProps) {
  const dict = translations[lang];
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const autoSyncTriggeredRef = useRef<boolean>(false);

  const [fileName, setFileName] = useState<string>('');
  const [sheets, setSheets] = useState<SpreadsheetSheet[]>([]);
  const [activeSheetIdx, setActiveSheetIdx] = useState<number>(0);
  const [parsingFile, setParsingFile] = useState(false);
  const [parseError, setParseError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const [googleSheetUrl, setGoogleSheetUrl] = useState<string>(() => readSavedGoogleSheetUrl());
  const [syncingGoogleSheet, setSyncingGoogleSheet] = useState(false);
  const [connectingGoogle, setConnectingGoogle] = useState(false);
  const [sheetsConnectedEmail, setSheetsConnectedEmail] = useState<string | null>(() =>
    getGoogleSheetsAccessToken() ? getGoogleSheetsTokenEmail() || auth.currentUser?.email || null : null
  );
  const [needsGoogleConnect, setNeedsGoogleConnect] = useState(false);
  const [lastSyncedTime, setLastSyncedTime] = useState<string>('');

  const activeSheet = sheets[activeSheetIdx] || null;
  const rawMatrix = activeSheet?.matrix || null;

  const [agencyTag, setAgencyTag] = useState<string>('ITeria');
  const [defaultStatus, setDefaultStatus] = useState<VacancyStatus>('active');
  const [onlyActual, setOnlyActual] = useState<boolean>(true);
  const [hideDuplicates, setHideDuplicates] = useState<boolean>(true);
  const [search, setSearch] = useState<string>('');
  const [citizenshipFilter, setCitizenshipFilter] = useState<'' | CitizenshipCode | 'UNSPECIFIED'>('');

  const [columnMapping, setColumnMapping] = useState<ColumnMappingOverride>({});
  const [showColumnMapper, setShowColumnMapper] = useState<boolean>(false);
  const [rowOverrides, setRowOverrides] = useState<
    Record<string, { salary?: string; fullDescription?: string }>
  >({});

  const [selectedKeys, setSelectedKeys] = useState<Set<string>>(new Set());
  const [importedKeys, setImportedKeys] = useState<Set<string>>(new Set());
  const [previewKey, setPreviewKey] = useState<string | null>(null);

  const [importing, setImporting] = useState(false);
  const [updatingChanged, setUpdatingChanged] = useState(false);
  const [showChangedList, setShowChangedList] = useState(false);
  const [updatedBySyncIds, setUpdatedBySyncIds] = useState<Set<string>>(new Set());
  const [archivingClosed, setArchivingClosed] = useState(false);
  const [showClosedList, setShowClosedList] = useState(false);
  const [archivedBySyncIds, setArchivedBySyncIds] = useState<Set<string>>(new Set());
  const [importProgress, setImportProgress] = useState<{ done: number; total: number }>({
    done: 0,
    total: 0,
  });
  const [importResult, setImportResult] = useState<{
    imported: number;
    failed: { title: string; reason: string }[];
    addedCities: string[];
  } | null>(null);

  const detectedSchema = useMemo(() => {
    if (!rawMatrix || rawMatrix.length < 2) return null;
    return detectSheetColumns(rawMatrix, `${fileName} ${activeSheet?.name || ''}`);
  }, [rawMatrix, fileName, activeSheet?.name]);

  const parsedRows = useMemo<ParsedImportedVacancy[]>(() => {
    if (!rawMatrix || rawMatrix.length < 2) return [];
    const base = mapMatrixToImportedVacancies(rawMatrix, {
      agencyTag,
      existingCities: cities,
      categories,
      existingVacancies,
      defaultStatus,
      sheetName: activeSheet?.name,
      columnMapping,
    });
    if (Object.keys(rowOverrides).length === 0) return base;
    return base.map((row) => {
      const ov = rowOverrides[row.rowKey];
      if (!ov) return row;
      const nextSalary =
        ov.salary !== undefined
          ? buildLocalizedSalary(ov.salary.trim() || 'Уточняйте у рекрутера')
          : row.vacancy.salary;
      const nextFull =
        ov.fullDescription !== undefined
          ? {
              ru: ov.fullDescription.slice(0, 3950),
              ua: ov.fullDescription.slice(0, 3950),
              pl: ov.fullDescription.slice(0, 3950),
            }
          : row.vacancy.fullDescription;
      return {
        ...row,
        vacancy: {
          ...row.vacancy,
          salary: nextSalary,
          fullDescription: nextFull,
        },
      };
    });
  }, [
    rawMatrix,
    activeSheet?.name,
    agencyTag,
    cities,
    categories,
    existingVacancies,
    defaultStatus,
    columnMapping,
    rowOverrides,
  ]);

  const baseFilteredRows = useMemo(() => {
    return parsedRows.filter((row) => {
      if (onlyActual && !row.isActual) return false;
      if (hideDuplicates && (row.isDuplicate || importedKeys.has(row.rowKey))) return false;
      return true;
    });
  }, [parsedRows, onlyActual, hideDuplicates, importedKeys]);

  const importCitizenshipCounts = useMemo(() => {
    const counts: Record<CitizenshipCode, number> = {
      UA: 0,
      MD: 0,
      BY: 0,
      GE: 0,
      PL: 0,
      OTHER: 0,
    };
    let unspecified = 0;
    baseFilteredRows.forEach((row) => {
      const acc = row.vacancy.acceptedCitizenships || [];
      if (acc.length === 0) {
        unspecified += 1;
        return;
      }
      CITIZENSHIP_OPTIONS.forEach((opt) => {
        if (acc.includes(opt.code)) {
          counts[opt.code] += 1;
        }
      });
    });
    return { counts, unspecified };
  }, [baseFilteredRows]);

  const visibleRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return baseFilteredRows.filter((row) => {
      if (citizenshipFilter) {
        const acc = row.vacancy.acceptedCitizenships || [];
        if (citizenshipFilter === 'UNSPECIFIED') {
          if (acc.length > 0) return false;
        } else if (!acc.includes(citizenshipFilter)) {
          return false;
        }
      }
      if (!q) return true;
      return (
        row.vacancy.title.ru.toLowerCase().includes(q) ||
        row.rawCity.toLowerCase().includes(q) ||
        row.resolvedCityLabel.toLowerCase().includes(q) ||
        row.rawCompany.toLowerCase().includes(q) ||
        row.sourceRowId.toLowerCase().includes(q) ||
        row.vacancy.salary.ru.toLowerCase().includes(q)
      );
    });
  }, [baseFilteredRows, citizenshipFilter, search]);

  const previewItem = useMemo(() => {
    if (previewKey) {
      const found = parsedRows.find((r) => r.rowKey === previewKey);
      if (found) return found;
    }
    return visibleRows[0] || parsedRows[0] || null;
  }, [previewKey, parsedRows, visibleRows]);

  const selectedItems = useMemo(
    () =>
      parsedRows.filter(
        (row) => selectedKeys.has(row.rowKey) && !importedKeys.has(row.rowKey)
      ),
    [parsedRows, selectedKeys, importedKeys]
  );

  const stats = useMemo(() => {
    const total = parsedRows.length;
    const actual = parsedRows.filter((r) => r.isActual).length;
    const duplicates = parsedRows.filter((r) => r.isDuplicate).length;
    return { total, actual, duplicates };
  }, [parsedRows]);

  // Smart reconciliation against existing CRM vacancies for this partner agency
  const reconciliation = useMemo(() => {
    const agencyClean = agencyTag.trim().toLowerCase();
    const newActualRows = parsedRows.filter(
      (r) => r.isActual && !r.isDuplicate && !importedKeys.has(r.rowKey)
    );
    const alreadyInCrmActual = parsedRows.filter((r) => r.isActual && r.isDuplicate).length;

    type ChangedEntry = {
      existing: Vacancy;
      parsed: ParsedImportedVacancy;
      changes: string[];
      salaryDiff?: string;
      restoredFromArchive: boolean;
    };

    if (parsedRows.length === 0) {
      return {
        agencyActiveCount: 0,
        newActualRows,
        alreadyInCrmActual,
        changedEntries: [] as ChangedEntry[],
        closedVacancies: [] as Vacancy[],
      };
    }

    const belongsToAgency = (v: Vacancy) => {
      if (!agencyClean) return false;
      const pNote = vacancyNotes[v.id];
      if (!pNote) return false;
      const factoryLow = (pNote.factoryName || '').toLowerCase();
      const noteLow = (pNote.note || '').toLowerCase();
      return (
        factoryLow.includes(agencyClean) ||
        noteLow.includes(`агентство: ${agencyClean}`)
      );
    };

    const cityCountryMap = new Map<string, CountryCode>(
      cities.map((c) => [c.id, (c.countryCode || 'PL') as CountryCode])
    );

    const existingByTitleCity = new Map<string, Vacancy>();
    const existingAgencyByCountryTitle = new Map<string, Vacancy>();
    existingVacancies.forEach((v) => {
      const tLow = v.title.ru.trim().toLowerCase();
      const vCountry = cityCountryMap.get(v.cityId) || 'PL';
      existingByTitleCity.set(`${tLow}|${v.cityId}`, v);
      const scopedKey = `${vCountry}|${tLow}`;
      if (belongsToAgency(v) && !existingAgencyByCountryTitle.has(scopedKey)) {
        existingAgencyByCountryTitle.set(scopedKey, v);
      }
    });

    const normCitizenships = (arr?: string[]) => [...(arr || [])].sort().join(',');
    const stripRowIdLine = (text: string) =>
      text
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter((line) => line && !/^id\s*строки\s*в\s*таблице/i.test(line))
        .join('\n');

    const changedEntries: ChangedEntry[] = [];
    const seenMatchedIds = new Set<string>();

    for (const parsed of parsedRows) {
      if (!parsed.isActual) continue;
      const tLow = parsed.vacancy.title.ru.trim().toLowerCase();
      // Match strictly within the same city OR same country+agency so CZ/LT rows never overwrite PL jobs
      const existing =
        existingByTitleCity.get(`${tLow}|${parsed.vacancy.cityId}`) ||
        existingAgencyByCountryTitle.get(`${parsed.countryCode}|${tLow}`);

      if (!existing || seenMatchedIds.has(existing.id) || updatedBySyncIds.has(existing.id)) {
        continue;
      }
      seenMatchedIds.add(existing.id);

      const changes: string[] = [];
      let salaryDiff: string | undefined;
      const restoredFromArchive = existing.status !== 'active';

      if (restoredFromArchive) {
        changes.push(
          lang === 'pl'
            ? 'wróciła z archiwum'
            : lang === 'ua'
              ? 'повернулася з архіву'
              : 'вернулась из архива'
        );
      }

      if (existing.salary.ru.trim() !== parsed.vacancy.salary.ru.trim()) {
        changes.push(lang === 'pl' ? 'stawka' : 'ставка');
        salaryDiff = `${existing.salary.ru} → ${parsed.vacancy.salary.ru}`;
      }

      if ((existing.spotsLeft ?? null) !== (parsed.vacancy.spotsLeft ?? null)) {
        changes.push(lang === 'pl' ? 'miejsca' : lang === 'ua' ? 'місця' : 'места');
      }

      if ((existing.nextArrivalDate || '') !== (parsed.vacancy.nextArrivalDate || '')) {
        changes.push(lang === 'pl' ? 'przyjazd' : lang === 'ua' ? 'заїзд' : 'заезд');
      }

      if (existing.tags.includes('urgent') !== parsed.vacancy.tags.includes('urgent')) {
        changes.push(lang === 'pl' ? 'pilność' : lang === 'ua' ? 'терміновість' : 'срочность');
      }

      if (
        normCitizenships(existing.acceptedCitizenships) !==
          normCitizenships(parsed.vacancy.acceptedCitizenships) ||
        (existing.acceptedCitizenshipOther || '').trim() !==
          (parsed.vacancy.acceptedCitizenshipOther || '').trim()
      ) {
        changes.push(
          lang === 'pl' ? 'obywatelstwa' : lang === 'ua' ? 'громадянства' : 'гражданства'
        );
      }

      if (existing.fullDescription.ru.trim() !== parsed.vacancy.fullDescription.ru.trim()) {
        changes.push(lang === 'pl' ? 'opis' : lang === 'ua' ? 'опис' : 'описание');
      }

      const existingNote = vacancyNotes[existing.id];
      if (existingNote) {
        const noteChanged =
          stripRowIdLine(existingNote.note || '') !== stripRowIdLine(parsed.privateNote.note) ||
          (existingNote.factoryName || '').trim() !== parsed.privateNote.factoryName.trim() ||
          (existingNote.maxAgeLimit ?? null) !== (parsed.privateNote.maxAgeLimit ?? null);
        if (noteChanged) {
          changes.push(
            lang === 'pl' ? 'B2B / notatka' : lang === 'ua' ? 'B2B / нотатка' : 'B2B / заметка'
          );
        }
      }

      if (changes.length > 0) {
        changedEntries.push({
          existing,
          parsed,
          changes,
          salaryDiff,
          restoredFromArchive,
        });
      }
    }

    if (!agencyClean) {
      return {
        agencyActiveCount: 0,
        newActualRows,
        alreadyInCrmActual,
        changedEntries,
        closedVacancies: [] as Vacancy[],
      };
    }

    const sheetCountryCodes = new Set(parsedRows.map((r) => r.countryCode));
    if (activeSheet?.detectedCountry) {
      sheetCountryCodes.add(activeSheet.detectedCountry);
    }

    const agencyActive = existingVacancies.filter((v) => {
      if (v.status !== 'active') return false;
      if (archivedBySyncIds.has(v.id)) return false;
      if (!belongsToAgency(v)) return false;
      const vacCountry = cityCountryMap.get(v.cityId) || 'PL';
      return sheetCountryCodes.size === 0 || sheetCountryCodes.has(vacCountry);
    });

    const actualKeySet = new Set<string>();
    const actualCountryTitleSet = new Set<string>();
    parsedRows.forEach((r) => {
      if (!r.isActual) return;
      const tLow = r.vacancy.title.ru.trim().toLowerCase();
      actualKeySet.add(`${tLow}|${r.vacancy.cityId}`);
      actualCountryTitleSet.add(`${r.countryCode}|${tLow}`);
    });

    const closedVacancies = agencyActive.filter((v) => {
      const tLow = v.title.ru.trim().toLowerCase();
      const vCountry = cityCountryMap.get(v.cityId) || 'PL';
      return (
        !actualKeySet.has(`${tLow}|${v.cityId}`) &&
        !actualCountryTitleSet.has(`${vCountry}|${tLow}`)
      );
    });

    return {
      agencyActiveCount: agencyActive.length,
      newActualRows,
      alreadyInCrmActual,
      changedEntries,
      closedVacancies,
    };
  }, [
    agencyTag,
    parsedRows,
    activeSheet?.detectedCountry,
    cities,
    existingVacancies,
    vacancyNotes,
    importedKeys,
    archivedBySyncIds,
    updatedBySyncIds,
    lang,
  ]);

  const handleSelectAllNew = () => {
    const keys = reconciliation.newActualRows.map((r) => r.rowKey);
    setSelectedKeys(new Set(keys));
    if (reconciliation.newActualRows[0]) {
      setPreviewKey(reconciliation.newActualRows[0].rowKey);
    }
  };

  const handleUpdateChangedVacancies = async () => {
    if (reconciliation.changedEntries.length === 0 || updatingChanged || importing) return;
    setUpdatingChanged(true);

    const availableCityIds = new Set(cities.map((c) => c.id));
    const fallbackCityId =
      cities.find((c) => c.id === 'warszawa')?.id ||
      cities.find((c) => (c.countryCode || 'PL') === 'PL')?.id ||
      cities[0]?.id ||
      'warszawa';

    // Ensure any newly referenced Polish hubs exist before saving updated vacancies
    const hubsToAddMap = new Map<string, City>();
    for (const entry of reconciliation.changedEntries) {
      const sug = entry.parsed.suggestedNewCity;
      if (sug && !availableCityIds.has(sug.id) && !hubsToAddMap.has(sug.id)) {
        if (cities.length + hubsToAddMap.size < MAX_FIRESTORE_CITIES) {
          hubsToAddMap.set(sug.id, sug);
        }
      }
    }
    if (hubsToAddMap.size > 0) {
      const newHubs = Array.from(hubsToAddMap.values());
      try {
        await onSaveCities([...cities, ...newHubs]);
        newHubs.forEach((c) => availableCityIds.add(c.id));
      } catch (err) {
        console.error('Failed to auto-add Polish hub cities during update:', err);
      }
    }

    const updatedIds: string[] = [];
    const nowIso = new Date().toISOString();

    for (const entry of reconciliation.changedEntries) {
      const countryFallbackId =
        cities.find((c) => (c.countryCode || 'PL') === entry.parsed.countryCode)?.id ||
        fallbackCityId;
      const safeCityId = availableCityIds.has(entry.parsed.vacancy.cityId)
        ? entry.parsed.vacancy.cityId
        : availableCityIds.has(entry.existing.cityId)
          ? entry.existing.cityId
          : countryFallbackId;

      // Preserve existing.id and existing.createdAt so direct links & Firestore update rules stay intact
      const updatedVacancy: Vacancy = {
        ...entry.parsed.vacancy,
        id: entry.existing.id,
        createdAt: entry.existing.createdAt,
        updatedAt: nowIso,
        status: 'active',
        cityId: safeCityId,
      };

      try {
        await onSaveVacancy(updatedVacancy, entry.parsed.privateNote, { silent: true });
        updatedIds.push(entry.existing.id);
      } catch (err) {
        console.error('Failed to update changed vacancy:', entry.existing.id, err);
      }
    }

    if (updatedIds.length > 0) {
      setUpdatedBySyncIds((prev) => {
        const next = new Set(prev);
        updatedIds.forEach((id) => next.add(id));
        return next;
      });
      onShowToast(
        lang === 'pl'
          ? `Zaktualizowano ofert: ${updatedIds.length}`
          : lang === 'ua'
            ? `Оновлено вакансій: ${updatedIds.length}`
            : `Обновлено вакансий: ${updatedIds.length}`
      );
    }

    setUpdatingChanged(false);
    setShowChangedList(false);
  };

  const handleArchiveClosedVacancies = async () => {
    if (!onArchiveVacancy || reconciliation.closedVacancies.length === 0 || archivingClosed) return;
    setArchivingClosed(true);
    const archivedIds: string[] = [];
    for (const v of reconciliation.closedVacancies) {
      try {
        await onArchiveVacancy(v.id);
        archivedIds.push(v.id);
      } catch (err) {
        console.error('Failed to archive closed vacancy:', v.id, err);
      }
    }
    if (archivedIds.length > 0) {
      setArchivedBySyncIds((prev) => {
        const next = new Set(prev);
        archivedIds.forEach((id) => next.add(id));
        return next;
      });
      onShowToast(
        lang === 'pl'
          ? `Przeniesiono do archiwum: ${archivedIds.length}`
          : lang === 'ua'
            ? `Перенесено в архів: ${archivedIds.length}`
            : `Перенесено в архив закрытых вакансий: ${archivedIds.length}`
      );
    }
    setArchivingClosed(false);
    setShowClosedList(false);
  };

  const handleSwitchSheet = (idx: number) => {
    if (importing || updatingChanged || archivingClosed || idx === activeSheetIdx) return;
    setActiveSheetIdx(idx);
    setColumnMapping({});
    setRowOverrides({});
    setSelectedKeys(new Set());
    setImportedKeys(new Set());
    setUpdatedBySyncIds(new Set());
    setShowChangedList(false);
    setArchivedBySyncIds(new Set());
    setShowClosedList(false);
    setImportResult(null);
    setPreviewKey(null);
    setSearch('');
    setCitizenshipFilter('');
    const targetSheet = sheets[idx];
    if (targetSheet?.matrix) {
      const detected = detectSheetColumns(targetSheet.matrix, `${fileName} ${targetSheet.name}`);
      if (detected.detectedAgencyTag) {
        setAgencyTag(detected.detectedAgencyTag);
      }
    }
  };

  const handleFile = async (file: File) => {
    setParsingFile(true);
    setParseError(null);
    setImportResult(null);
    try {
      const loadedSheets = await readSpreadsheetSheets(file);
      const validSheets = loadedSheets.filter((s) => s.matrix && s.matrix.length >= 2);
      if (validSheets.length === 0) {
        throw new Error(
          lang === 'pl'
            ? 'Plik jest pusty lub nie zawiera wierszy z ofertami.'
            : lang === 'ua'
              ? 'Файл порожній або не містить рядків із вакансіями.'
              : 'Файл пустой или не содержит строк с вакансиями.'
        );
      }
      const detected = detectSheetColumns(
        validSheets[0].matrix,
        `${file.name} ${validSheets[0].name}`
      );
      if (detected.detectedAgencyTag) {
        setAgencyTag(detected.detectedAgencyTag);
      }
      setFileName(file.name);
      setSheets(validSheets);
      setActiveSheetIdx(0);
      setColumnMapping({});
      setShowColumnMapper(false);
      setRowOverrides({});
      setSelectedKeys(new Set());
      setImportedKeys(new Set());
      setUpdatedBySyncIds(new Set());
      setShowChangedList(false);
      setArchivedBySyncIds(new Set());
      setShowClosedList(false);
      setPreviewKey(null);
      setSearch('');
      setCitizenshipFilter('');
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : lang === 'pl'
            ? 'Nie udało się odczytać pliku. Użyj formatu .xlsx lub .csv.'
            : lang === 'ua'
              ? 'Не вдалося прочитати файл. Використовуйте формат .xlsx або .csv.'
              : 'Не удалось прочитать файл. Используйте формат .xlsx или .csv.';
      setParseError(msg);
    } finally {
      setParsingFile(false);
    }
  };

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      void handleFile(file);
    }
    e.target.value = '';
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void handleFile(file);
    }
  };

  const applyGoogleSpreadsheetResult = (
    result: GoogleSpreadsheetReadResult,
    targetUrl: string
  ) => {
    const validSheets: SpreadsheetSheet[] = [];
    let preferredIdx = 0;

    for (const tab of result.tabs) {
      if (!tab.matrix || tab.matrix.length < 2) continue;
      const sheetObj: SpreadsheetSheet = {
        name: tab.name,
        matrix: tab.matrix,
        detectedCountry: detectCountryForSheet(tab.name, tab.matrix),
      };
      if (result.requestedGid !== null && tab.sheetId === result.requestedGid) {
        preferredIdx = validSheets.length;
      }
      validSheets.push(sheetObj);
    }

    if (validSheets.length === 0) {
      throw new Error(
        lang === 'pl'
          ? 'Arkusz Google jest pusty lub nie zawiera wierszy z ofertami.'
          : lang === 'ua'
            ? 'Google Таблиця порожня або не містить рядків із вакансіями.'
            : 'Google Таблица пустая или не содержит строк с вакансиями.'
      );
    }

    try {
      window.localStorage.setItem(GOOGLE_SHEET_URL_STORAGE_KEY, targetUrl);
    } catch {
      // Ignore restricted storage
    }

    const detected = detectSheetColumns(
      validSheets[preferredIdx].matrix,
      `${result.title} ${validSheets[preferredIdx].name}`
    );
    if (detected.detectedAgencyTag) {
      setAgencyTag(detected.detectedAgencyTag);
    }

    setGoogleSheetUrl(targetUrl);
    onSavedSheetUrlChange?.(targetUrl);
    setFileName(`${result.title} (Google Sheets)`);
    setSheets(validSheets);
    setActiveSheetIdx(preferredIdx);
    setColumnMapping({});
    setShowColumnMapper(false);
    setRowOverrides({});
    setSelectedKeys(new Set());
    setImportedKeys(new Set());
    setUpdatedBySyncIds(new Set());
    setShowChangedList(false);
    setArchivedBySyncIds(new Set());
    setShowClosedList(false);
    setPreviewKey(null);
    setSearch('');
    setCitizenshipFilter('');
    setNeedsGoogleConnect(false);

    const now = new Date();
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    setLastSyncedTime(`${hh}:${mm}`);

    onShowToast(
      lang === 'pl'
        ? `Pobrano świeże dane z Google Sheets (${validSheets.length} ark.)!`
        : lang === 'ua'
          ? `Свіжі дані завантажено з Google Таблиць (${validSheets.length} арк.)!`
          : `Свежие данные загружены из Google Таблиц (${validSheets.length} лист.)!`
    );
  };

  const formatGooglePopupError = (err: unknown): string => {
    const raw = err instanceof Error ? err.message : String(err || '');
    const lower = raw.toLowerCase();
    if (lower.includes('popup-closed-by-user') || lower.includes('cancelled-popup-request')) {
      return lang === 'pl'
        ? 'Okno logowania Google zostało zamknięte. Jeśli Google pokazał „Dostęp zablokowany” dla drugiego konta — dodaj ten e-mail do Test Users w Google Cloud lub wgraj plik Excel (.xlsx).'
        : lang === 'ua'
          ? 'Вікно входу Google було закрито. Якщо Google показав «Доступ заблоковано» для другої пошти — додайте її в Test users у Google Cloud або завантажте файл Excel (.xlsx).'
          : 'Окно входа Google было закрыто. Если Google показал «Доступ заблокирован» для второй почты — используйте u8507398526@gmail.com, либо добавьте вторую почту в Test users в Google Cloud, либо загрузите файл Excel (.xlsx).';
    }
    if (lower.includes('popup-blocked')) {
      return lang === 'pl'
        ? 'Przeglądarka zablokowała okno Google. Zezwól na wyskakujące okna i kliknij przycisk „Połącz Google Sheets”.'
        : lang === 'ua'
          ? 'Браузер заблокував вікно Google. Дозвольте спливаючі вікна і натисніть «Підключити Google Таблиці».'
          : 'Браузер заблокировал всплывающее окно Google. Разрешите всплывающие окна и нажмите «Подключить Google Таблицы».';
    }
    if (raw === 'GOOGLE_SHEETS_TOKEN_MISSING') {
      return lang === 'pl'
        ? 'Nie udało się uzyskać zgody na odczyt Google Sheets. Zaznacz pole odczytu arkuszy w oknie Google.'
        : lang === 'ua'
          ? 'Не вдалося отримати дозвіл на читання Google Таблиць. Поставте галочку доступу до таблиць у вікні Google.'
          : 'Не удалось получить разрешение на чтение Google Таблиц. Отметьте галочку чтения таблиц в окне Google.';
    }
    return raw || (lang === 'pl'
      ? 'Nie udało się połączyć z Google Sheets.'
      : lang === 'ua'
        ? 'Не вдалося підключити Google Таблиці.'
        : 'Не удалось подключить Google Таблицы.');
  };

  const handleConnectGoogleSheets = async (options?: {
    forceConsent?: boolean;
    autoLoadAfterConnect?: boolean;
  }) => {
    setConnectingGoogle(true);
    setParseError(null);
    try {
      const { accessToken, email } = await requestGoogleSheetsAccessToken({
        forceConsent: options?.forceConsent,
      });
      const resolvedEmail = email || auth.currentUser?.email || 'Google';
      setSheetsConnectedEmail(resolvedEmail);
      setNeedsGoogleConnect(false);

      if (options?.autoLoadAfterConnect !== false && googleSheetUrl.trim()) {
        await handleSyncFromGoogleSheet(googleSheetUrl.trim(), {
          accessTokenOverride: accessToken,
          connectedEmailOverride: resolvedEmail,
        });
      } else {
        onShowToast(
          lang === 'pl'
            ? `Połączono Google Sheets (${resolvedEmail})`
            : lang === 'ua'
              ? `Google Таблиці підключено (${resolvedEmail})`
              : `Google Таблицы подключены (${resolvedEmail})`
        );
      }
    } catch (err) {
      setParseError(formatGooglePopupError(err));
    } finally {
      setConnectingGoogle(false);
    }
  };

  const handleSyncFromGoogleSheet = async (
    overrideUrl?: string,
    opts?: {
      isAutoSync?: boolean;
      accessTokenOverride?: string;
      connectedEmailOverride?: string | null;
    }
  ) => {
    const targetUrl = (overrideUrl ?? googleSheetUrl).trim();
    if (!targetUrl) {
      setParseError(
        lang === 'pl'
          ? 'Wklej link do Arkusza Google (https://docs.google.com/spreadsheets/d/...).'
          : lang === 'ua'
            ? 'Вставте посилання на Google Таблицю (https://docs.google.com/spreadsheets/d/...).'
            : 'Вставьте ссылку на Google Таблицу (https://docs.google.com/spreadsheets/d/...).'
      );
      return;
    }

    if (!/^https:\/\/docs\.google\.com\/spreadsheets\/d\//i.test(targetUrl)) {
      setParseError(
        lang === 'pl'
          ? 'Link musi zaczynać się od https://docs.google.com/spreadsheets/d/...'
          : lang === 'ua'
            ? 'Посилання має починатися з https://docs.google.com/spreadsheets/d/...'
            : 'Ссылка должна начинаться с https://docs.google.com/spreadsheets/d/...'
      );
      return;
    }

    setSyncingGoogleSheet(true);
    setParseError(null);
    setImportResult(null);

    try {
      const standardTarget = extractGoogleSpreadsheetTarget(targetUrl);
      let accessToken = opts?.accessTokenOverride || getGoogleSheetsAccessToken();
      let connectedEmail =
        opts?.connectedEmailOverride ??
        getGoogleSheetsTokenEmail() ??
        auth.currentUser?.email ??
        null;

      // If this is a standard Google Sheet URL and user explicitly clicked load without a cached OAuth token yet,
      // request Google Sheets read-only access synchronously right inside the click handler (avoids popup blockers).
      if (standardTarget && !accessToken && !opts?.isAutoSync) {
        try {
          const authRes = await requestGoogleSheetsAccessToken();
          accessToken = authRes.accessToken;
          connectedEmail = authRes.email || auth.currentUser?.email || null;
          setSheetsConnectedEmail(connectedEmail);
          setNeedsGoogleConnect(false);
        } catch (popupErr) {
          // If user closed popup or it was blocked, still try public fetch fallback before showing connect prompt
          console.warn('Google Sheets OAuth skipped/cancelled, trying public fallback:', popupErr);
        }
      }

      // Path 1: Authenticated client-side read via Google Sheets API v4 (works for private "View only" sheets!)
      if (standardTarget && accessToken) {
        try {
          const sheetData = await fetchGoogleSpreadsheetTabs(
            targetUrl,
            accessToken,
            lang,
            connectedEmail
          );
          applyGoogleSpreadsheetResult(sheetData, targetUrl);
          return;
        } catch (err) {
          if (err instanceof GoogleSheetsReadError) {
            if (err.code === 'AUTH_REQUIRED') {
              clearGoogleSheetsAccessToken();
              setSheetsConnectedEmail(null);
              setNeedsGoogleConnect(true);
              setParseError(err.message);
              return;
            }
            if (err.code === 'FORBIDDEN') {
              setNeedsGoogleConnect(true);
              setParseError(err.message);
              return;
            }
            throw err;
          }
          throw err;
        }
      }

      // Path 2: Public spreadsheet fallback (/api/fetch-google-sheet — e.g. published-to-web or "Anyone with link")
      const idToken = await auth.currentUser?.getIdToken();
      if (!idToken) {
        throw new Error(
          lang === 'pl'
            ? 'Zaloguj się jako administrator CRM, aby pobrać arkusz.'
            : lang === 'ua'
              ? 'Увійдіть як адміністратор CRM, щоб завантажити таблицю.'
              : 'Войдите как администратор CRM, чтобы загрузить таблицу.'
        );
      }

      const res = await fetch('/api/fetch-google-sheet', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({ url: targetUrl }),
      });

      const payload = (await res.json().catch(() => ({}))) as {
        error?: string;
        fileName?: string;
        mimeType?: string;
        dataBase64?: string;
      };

      if (!res.ok || !payload.dataBase64) {
        if (standardTarget && (res.status === 403 || res.status === 401)) {
          setNeedsGoogleConnect(true);
          setParseError(
            lang === 'pl'
              ? 'Ten arkusz jest prywatny („Udostępniono kilku osobom”). Kliknij poniżej „Połącz Google Sheets”, aby pobrać dane ze swojego konta Google.'
              : lang === 'ua'
                ? 'Ця таблиця закрита («Доступно кільком користувачам»). Натисніть нижче «Підключити Google Таблиці», щоб завантажити її через ваш Google-акаунт.'
                : 'Эта таблица закрытая («Доступно нескольким пользователям»). Нажмите ниже «Подключить Google Таблицы», чтобы прочитать её напрямую через ваш Google-аккаунт.'
          );
          return;
        }
        throw new Error(
          payload.error ||
            (lang === 'pl'
              ? 'Nie udało się pobrać Arkusza Google. Połącz konto Google poniżej.'
              : lang === 'ua'
                ? 'Не вдалося завантажити Google Таблицю. Підключіть Google-акаунт нижче.'
                : 'Не удалось загрузить Google Таблицу. Подключите Google-аккаунт ниже.')
        );
      }

      // Decode base64 bytes into a File object and pass into the existing multi-sheet parser
      const binaryStr = window.atob(payload.dataBase64);
      const bytes = new Uint8Array(binaryStr.length);
      for (let i = 0; i < binaryStr.length; i += 1) {
        bytes[i] = binaryStr.charCodeAt(i);
      }
      const fetchedFile = new File([bytes], payload.fileName || 'google-sheet.xlsx', {
        type:
          payload.mimeType ||
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      });

      try {
        window.localStorage.setItem(GOOGLE_SHEET_URL_STORAGE_KEY, targetUrl);
      } catch {
        // Ignore restricted storage
      }
      setGoogleSheetUrl(targetUrl);
      onSavedSheetUrlChange?.(targetUrl);

      await handleFile(fetchedFile);

      const now = new Date();
      const hh = String(now.getHours()).padStart(2, '0');
      const mm = String(now.getMinutes()).padStart(2, '0');
      setLastSyncedTime(`${hh}:${mm}`);

      onShowToast(
        lang === 'pl'
          ? 'Pobrano świeże dane z Google Sheets!'
          : lang === 'ua'
            ? 'Свіжі дані завантажено з Google Таблиць!'
            : 'Свежие данные загружены из Google Таблиц!'
      );
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : lang === 'pl'
            ? 'Błąd połączenia z Google Sheets.'
            : lang === 'ua'
              ? 'Помилка завантаження Google Таблиці.'
              : 'Ошибка загрузки Google Таблицы.';
      setParseError(msg);
    } finally {
      setSyncingGoogleSheet(false);
    }
  };

  useEffect(() => {
    if (!isOpen) {
      autoSyncTriggeredRef.current = false;
      return;
    }
    const token = getGoogleSheetsAccessToken();
    setSheetsConnectedEmail(
      token ? getGoogleSheetsTokenEmail() || auth.currentUser?.email || null : null
    );
    if (autoSyncSavedSheet && !autoSyncTriggeredRef.current) {
      const saved = (googleSheetUrl || readSavedGoogleSheetUrl()).trim();
      if (saved) {
        autoSyncTriggeredRef.current = true;
        void handleSyncFromGoogleSheet(saved, { isAutoSync: true });
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, autoSyncSavedSheet]);

  const toggleRowSelection = (rowKey: string) => {
    setSelectedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(rowKey)) next.delete(rowKey);
      else next.add(rowKey);
      return next;
    });
  };

  const selectFirstN = (count: number) => {
    const eligible = visibleRows.filter(
      (r) => !r.isDuplicate && !importedKeys.has(r.rowKey)
    );
    const slice = eligible.slice(0, count);
    setSelectedKeys(new Set(slice.map((r) => r.rowKey)));
    if (slice[0]) {
      setPreviewKey(slice[0].rowKey);
    }
  };

  const selectAllVisible = () => {
    const eligible = visibleRows.filter(
      (r) => !r.isDuplicate && !importedKeys.has(r.rowKey)
    );
    setSelectedKeys(new Set(eligible.map((r) => r.rowKey)));
    if (eligible[0] && !previewKey) {
      setPreviewKey(eligible[0].rowKey);
    }
  };

  const clearSelection = () => {
    setSelectedKeys(new Set());
  };

  const handleImportSelected = async () => {
    if (selectedItems.length === 0 || importing) return;
    setImporting(true);
    setImportResult(null);
    setImportProgress({ done: 0, total: selectedItems.length });

    const addedCities: string[] = [];
    const availableCityIds = new Set(cities.map((c) => c.id));
    const fallbackCityId =
      cities.find((c) => c.id === 'warszawa')?.id ||
      cities.find((c) => (c.countryCode || 'PL') === 'PL')?.id ||
      cities[0]?.id ||
      'warszawa';

    // 1. Collect any missing major Polish hub cities needed by selected rows (respecting 60-city limit)
    const hubsToAddMap = new Map<string, City>();
    for (const item of selectedItems) {
      if (
        item.suggestedNewCity &&
        !availableCityIds.has(item.suggestedNewCity.id) &&
        !hubsToAddMap.has(item.suggestedNewCity.id)
      ) {
        if (cities.length + hubsToAddMap.size < MAX_FIRESTORE_CITIES) {
          hubsToAddMap.set(item.suggestedNewCity.id, item.suggestedNewCity);
        }
      }
    }

    if (hubsToAddMap.size > 0) {
      const newHubs = Array.from(hubsToAddMap.values());
      try {
        await onSaveCities([...cities, ...newHubs]);
        newHubs.forEach((c) => {
          availableCityIds.add(c.id);
          addedCities.push(c.name.ru);
        });
      } catch (err) {
        console.error('Failed to auto-add Polish hub cities:', err);
      }
    }

    // 2. Save each selected vacancy + its strictly private CRM note sequentially
    let importedCount = 0;
    const failed: { title: string; reason: string }[] = [];
    const newlyImportedKeys: string[] = [];

    for (let i = 0; i < selectedItems.length; i += 1) {
      const item = selectedItems[i];
      const countryFallbackId =
        cities.find((c) => (c.countryCode || 'PL') === item.countryCode)?.id ||
        fallbackCityId;
      const safeCityId = availableCityIds.has(item.vacancy.cityId)
        ? item.vacancy.cityId
        : countryFallbackId;

      const vacancyToSave: Vacancy = {
        ...item.vacancy,
        cityId: safeCityId,
      };

      try {
        await onSaveVacancy(vacancyToSave, item.privateNote, { silent: true });
        importedCount += 1;
        newlyImportedKeys.push(item.rowKey);
      } catch (err) {
        const reason = err instanceof Error ? err.message : 'Ошибка сохранения в базу';
        failed.push({ title: item.vacancy.title.ru, reason });
      }
      setImportProgress({ done: i + 1, total: selectedItems.length });
    }

    if (newlyImportedKeys.length > 0) {
      setImportedKeys((prev) => {
        const next = new Set(prev);
        newlyImportedKeys.forEach((k) => next.add(k));
        return next;
      });
      setSelectedKeys((prev) => {
        const next = new Set(prev);
        newlyImportedKeys.forEach((k) => next.delete(k));
        return next;
      });
    }

    setImportResult({
      imported: importedCount,
      failed,
      addedCities,
    });
    setImporting(false);

    if (importedCount > 0) {
      const toastMsg =
        lang === 'pl'
          ? `Zaimportowano ofert: ${importedCount}`
          : lang === 'ua'
            ? `Імпортовано вакансій: ${importedCount}`
            : `Импортировано вакансий: ${importedCount}`;
      onShowToast(toastMsg);
    }
  };

  const getCategoryLabel = (catId: string) => {
    const found = categories.find((c) => c.id === catId);
    return found ? pickLocalized(found.name, lang) : catId;
  };

  const shiftLabel = (shiftType: Vacancy['shiftType']) => {
    if (shiftType === 'day_only') {
      return lang === 'pl' ? 'Bez nocek' : lang === 'ua' ? 'Без нічних змін' : 'Без ночных смен';
    }
    return lang === 'pl' ? 'Zmiany dzienne i nocne' : lang === 'ua' ? 'Денні та нічні зміни' : 'Дневные и ночные смены';
  };

  const tempLabel = (temp: Vacancy['temperatureType']) => {
    if (temp === 'cool') {
      return lang === 'pl' ? 'Chłodnia / chłodny zakład' : lang === 'ua' ? 'Прохолодний цех' : 'Прохладный цех';
    }
    return lang === 'pl' ? 'Ciepłe pomieszczenie' : lang === 'ua' ? 'Тепле приміщення' : 'Тёплое помещение';
  };

  const polishLabel = (req: Vacancy['polishRequirement']) => {
    if (req === 'conversational') {
      return lang === 'pl' ? 'Polski komunikatywny' : lang === 'ua' ? 'Польська розмовна' : 'Польский разговорный';
    }
    if (req === 'basic') {
      return lang === 'pl' ? 'Podstawowy polski' : lang === 'ua' ? 'Базова польська' : 'Базовый польский';
    }
    return lang === 'pl' ? 'Bez języka' : lang === 'ua' ? 'Без знання мови' : 'Без знания языка';
  };

  const handleClose = () => {
    if (importing || updatingChanged || archivingClosed) return;
    onClose();
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#1E0A3C]/65 p-2 backdrop-blur-sm sm:p-4"
          onClick={handleClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.97, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 12 }}
            transition={{ duration: 0.18 }}
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[94vh] w-full max-w-[1320px] flex-col overflow-hidden rounded-3xl border border-amber-900/25 bg-[#FFF9ED] shadow-2xl"
          >
            {/* Header */}
            <div className="flex items-center justify-between gap-3 border-b border-amber-900/20 bg-gradient-to-r from-[#F6E8C3] via-[#FAF0D7] to-[#F3E8FF] px-5 py-4">
              <div className="flex items-center gap-3 min-w-0">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#9333EA] to-[#7E22CE] text-white shadow-sm">
                  <FileSpreadsheet className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <h2 className="truncate text-base font-extrabold text-[#2E1065] sm:text-lg">
                    {lang === 'pl'
                      ? 'Google Sheets / Excel (.xlsx) / CSV'
                      : lang === 'ua'
                        ? 'Google Таблиця / Excel (.xlsx) / CSV'
                        : 'Google Таблица / Excel (.xlsx) / CSV'}
                  </h2>
                  <p className="truncate text-xs text-[#6B4C8A]">
                    {lang === 'pl'
                      ? 'Wybierz potrzebne pozycje, sprawdź podgląd — B2B, nazwa firmy i agencja zapiszą się wyłącznie w prywatnej notatce CRM.'
                      : lang === 'ua'
                        ? 'Виберіть потрібні позиції та перевірте вигляд — B2B, назва компанії й агентство підуть лише у приватну нотатку CRM.'
                        : 'Выберите нужные позиции и проверьте карточку — B2B, компания и агентство сохранятся только в приватной заметке CRM.'}
                  </p>
                </div>
              </div>

              <button
                type="button"
                disabled={importing}
                onClick={handleClose}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-amber-900/20 bg-[#FAF0D7] text-[#5B3E82] hover:bg-[#F3E8FF] disabled:opacity-50"
                aria-label="Close"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Hidden File Input */}
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.xlsm,.csv,.txt"
              onChange={handleFileInputChange}
              className="hidden"
            />

            {/* Body */}
            {!rawMatrix ? (
              <div className="flex-1 overflow-y-auto p-5 sm:p-8">
                <div className="mx-auto max-w-2xl space-y-5">
                  {/* Direct Google Sheets Link Sync Card */}
                  <div className="rounded-3xl border-2 border-emerald-400/75 bg-gradient-to-br from-emerald-50/95 via-[#FAF0D7]/60 to-[#F3E8FF]/65 p-5 shadow-xs sm:p-6">
                    <div className="flex items-start gap-3">
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-600 to-teal-600 text-white shadow-sm">
                        {syncingGoogleSheet ? (
                          <Loader2 className="h-5 w-5 animate-spin" />
                        ) : (
                          <Link2 className="h-5 w-5" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <h3 className="text-base font-extrabold text-[#2E1065]">
                          {lang === 'pl'
                            ? 'Synchronizacja bezpośrednio z linku Google Sheets'
                            : lang === 'ua'
                              ? 'Оновлення напряму за посиланням з Google Таблиць'
                              : 'Загрузка напрямую по ссылке из Google Таблиц'}
                        </h3>
                        <p className="mt-1 text-xs leading-relaxed text-[#4A2B73]">
                          {lang === 'pl'
                            ? 'Wklej link raz — zapamiętamy go. Pobierze wszystkie zakładki (Polska, Czechy, Litwa…) i kolumnę „Przyjmowane obywatelstwa” bez ręcznego pobierania pliku.'
                            : lang === 'ua'
                              ? 'Вставте посилання один раз — браузер запам’ятає його. Підтягнуться всі вкладки (Польща, Чехія, Литва…) та колонка «Приймають громадян» без скачування файлу.'
                              : 'Вставьте ссылку один раз — она сохранится. Подтянутся сразу все вкладки (Польша, Чехия, Литва…) и колонка «Принимаемые гражданства» без скачивания файла.'}
                        </p>
                      </div>
                    </div>

                    <div className="mt-4 flex flex-col gap-2 sm:flex-row">
                      <input
                        type="url"
                        value={googleSheetUrl}
                        disabled={syncingGoogleSheet || parsingFile}
                        onChange={(e) => setGoogleSheetUrl(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            void handleSyncFromGoogleSheet();
                          }
                        }}
                        placeholder="https://docs.google.com/spreadsheets/d/..."
                        className="min-h-[44px] flex-1 rounded-xl border border-emerald-500/45 bg-white/95 px-3.5 py-2 text-xs font-semibold text-[#2E1065] placeholder:text-[#8E73A8] focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-200"
                      />
                      <button
                        type="button"
                        disabled={syncingGoogleSheet || parsingFile || !googleSheetUrl.trim()}
                        onClick={() => void handleSyncFromGoogleSheet()}
                        className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 px-5 py-2.5 text-xs font-extrabold text-white shadow-sm hover:from-emerald-700 hover:to-teal-700 disabled:opacity-60 whitespace-nowrap"
                      >
                        {syncingGoogleSheet ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <RefreshCw className="h-4 w-4" />
                        )}
                        <span>
                          {syncingGoogleSheet
                            ? lang === 'pl'
                              ? 'Pobieranie...'
                              : lang === 'ua'
                                ? 'Завантаження...'
                                : 'Загружаем...'
                            : lang === 'pl'
                              ? 'Pobierz z Google Sheets'
                              : lang === 'ua'
                                ? 'Завантажити з Google Таблиці'
                                : 'Загрузить из Google Таблицы'}
                        </span>
                      </button>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-emerald-300/70 bg-white/80 px-3.5 py-2.5">
                      {sheetsConnectedEmail ? (
                        <>
                          <div className="flex items-center gap-2 text-xs font-bold text-emerald-900">
                            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                            <span>
                              {lang === 'pl'
                                ? `Google Sheets połączone (${sheetsConnectedEmail})`
                                : lang === 'ua'
                                  ? `Google Таблиці підключено (${sheetsConnectedEmail})`
                                  : `Google Таблицы подключены (${sheetsConnectedEmail})`}
                            </span>
                          </div>
                          <button
                            type="button"
                            disabled={connectingGoogle || syncingGoogleSheet}
                            onClick={() =>
                              void handleConnectGoogleSheets({
                                forceConsent: true,
                                autoLoadAfterConnect: false,
                              })
                            }
                            className="text-[11px] font-bold text-[#7E22CE] underline underline-offset-2 hover:text-[#2E1065] disabled:opacity-50"
                          >
                            {lang === 'pl'
                              ? 'Zmień konto Google'
                              : lang === 'ua'
                                ? 'Змінити Google-акаунт'
                                : 'Сменить Google-аккаунт'}
                          </button>
                        </>
                      ) : (
                        <>
                          <div className="min-w-0 flex-1 text-[11px] font-semibold leading-relaxed text-emerald-950">
                            🔒{' '}
                            {lang === 'pl'
                              ? 'Działa również z prywatnymi arkuszami („Tylko do odczytu” / „Udostępniono kilku osobom”) — połącz swoje konto Google (tylko odczyt).'
                              : lang === 'ua'
                                ? 'Працює навіть із закритими таблицями («Тільки перегляд» / «Доступно кільком користувачам») — підключіть ваш Google-акаунт (тільки читання).'
                                : 'Работает даже с закрытыми таблицами («Только просмотр» / «Доступно нескольким пользователям») — подключите ваш Google-аккаунт (только чтение).'}
                          </div>
                          <GoogleConnectButton
                            loading={connectingGoogle}
                            disabled={syncingGoogleSheet || parsingFile}
                            onClick={() =>
                              void handleConnectGoogleSheets({
                                forceConsent: needsGoogleConnect,
                                autoLoadAfterConnect: true,
                              })
                            }
                            label={
                              lang === 'pl'
                                ? 'Połącz z Google Sheets'
                                : lang === 'ua'
                                  ? 'Підключити Google Таблиці'
                                  : 'Подключить Google Таблицы'
                            }
                          />
                        </>
                      )}
                    </div>

                    {parseError && (
                      <div className="mt-3 space-y-2.5 rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-3 text-xs font-bold text-rose-800">
                        <div className="flex items-start gap-2">
                          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                          <span>{parseError}</span>
                        </div>
                        {needsGoogleConnect && (
                          <GoogleConnectButton
                            loading={connectingGoogle}
                            disabled={syncingGoogleSheet || parsingFile}
                            onClick={() =>
                              void handleConnectGoogleSheets({
                                forceConsent: true,
                                autoLoadAfterConnect: true,
                              })
                            }
                            label={
                              lang === 'pl'
                                ? 'Zaloguj przez Google i pobierz arkusz'
                                : lang === 'ua'
                                  ? 'Увійти через Google і завантажити таблицю'
                                  : 'Войти через Google и загрузить таблицу'
                            }
                          />
                        )}
                      </div>
                    )}
                  </div>

                  {/* Divider */}
                  <div className="flex items-center gap-3 text-[11px] font-extrabold uppercase tracking-wider text-[#8E73A8]">
                    <div className="h-px flex-1 bg-amber-900/15" />
                    <span>
                      {lang === 'pl'
                        ? 'lub wgraj plik z komputera'
                        : lang === 'ua'
                          ? 'або завантажте файл із комп’ютера'
                          : 'или загрузите файл с компьютера'}
                    </span>
                    <div className="h-px flex-1 bg-amber-900/15" />
                  </div>

                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDragging(true);
                  }}
                  onDragLeave={() => setIsDragging(false)}
                  onDrop={handleDrop}
                  className={`flex flex-col items-center justify-center rounded-3xl border-2 border-dashed p-6 text-center transition-colors sm:p-8 ${
                    isDragging
                      ? 'border-[#9333EA] bg-[#F3E8FF]/70'
                      : 'border-amber-900/30 bg-[#FAF0D7]/70 hover:border-[#9333EA]/60'
                  }`}
                >
                  <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-[#9333EA] to-[#7E22CE] text-white shadow-md">
                    {parsingFile ? (
                      <Loader2 className="h-6 w-6 animate-spin" />
                    ) : (
                      <Upload className="h-6 w-6" />
                    )}
                  </div>

                  <h3 className="text-base font-extrabold text-[#2E1065]">
                    {lang === 'pl'
                      ? 'Przeciągnij plik Excel (.xlsx) lub CSV tutaj'
                      : lang === 'ua'
                        ? 'Перетягніть таблицю Excel (.xlsx) або CSV сюди'
                        : 'Перетащите таблицу Excel (.xlsx) или CSV сюда'}
                  </h3>
                  <p className="mt-1.5 max-w-md text-xs text-[#5B3E82]">
                    {lang === 'pl'
                      ? 'System obsługuje wieloarkuszowe pliki Excel (.xlsx — np. Polska, Czechy, Litwa) oraz CSV: automatycznie rozpozna kraj, miasto, stawkę (zł, CZK, €) i ukryte dane B2B.'
                      : lang === 'ua'
                        ? 'Підтримуються файли Excel із кількома вкладками (.xlsx — наприклад, Польща, Чехія, Литва) та CSV: система сама розпізнає країну, місто, ставку (зл, крони, €) і приховані B2B.'
                        : 'Поддерживаются файлы Excel с несколькими вкладками (.xlsx — например, Польша, Чехия, Литва) и CSV: система сама распознает страну, город, ставку (зл, кроны, €) и скрытые B2B.'}
                  </p>

                  <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
                    <button
                      type="button"
                      disabled={parsingFile || syncingGoogleSheet}
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-gradient-to-r from-[#9333EA] to-[#A855F7] px-5 py-2 text-xs font-bold text-white shadow-md shadow-purple-500/25 hover:from-[#7E22CE] hover:to-[#9333EA] disabled:opacity-60"
                    >
                      <FileSpreadsheet className="h-4 w-4" />
                      <span>
                        {lang === 'pl'
                          ? 'Wybierz plik Excel / CSV'
                          : lang === 'ua'
                            ? 'Вибрати файл Excel / CSV'
                            : 'Выбрать файл Excel / CSV'}
                      </span>
                    </button>
                  </div>

                  {/* Privacy Guarantee Card */}
                  <div className="mt-8 grid w-full grid-cols-1 gap-3 text-left sm:grid-cols-2">
                    <div className="rounded-2xl border border-emerald-300/70 bg-emerald-50/80 p-4">
                      <div className="flex items-center gap-2 text-xs font-extrabold text-emerald-900">
                        <ShieldCheck className="h-4 w-4 text-emerald-700" />
                        <span>
                          {lang === 'pl'
                            ? 'Pełna prywatność B2B'
                            : lang === 'ua'
                              ? 'Повна приватність B2B'
                              : 'Полная приватность B2B'}
                        </span>
                      </div>
                      <p className="mt-1.5 text-xs leading-relaxed text-emerald-800">
                        {lang === 'pl'
                          ? 'Stawka B2B, nazwa firmy, limit wieku i etykieta agencji (np. ITeria) trafiają wyłącznie do prywatnej notatki w CRM.'
                          : lang === 'ua'
                            ? 'Колонки B2B, назва компанії, вік і позначка агентства (напр. ITeria) зберігаються виключно у приватній нотатці CRM.'
                            : 'Колонки B2B, название компании, возраст и пометка агентства (например, ITeria) сохраняются только в приватной заметке CRM.'}
                      </p>
                    </div>
                    <div className="rounded-2xl border border-purple-300/70 bg-purple-50/80 p-4">
                      <div className="flex items-center gap-2 text-xs font-extrabold text-[#2E1065]">
                        <Sparkles className="h-4 w-4 text-[#9333EA]" />
                        <span>
                          {lang === 'pl'
                            ? 'Wybór 1 próbnej lub po 10 sztuk'
                            : lang === 'ua'
                              ? 'Можна додати 1 пробну або перші 10'
                              : 'Можно загрузить 1 пробную или первые 10'}
                        </span>
                      </div>
                      <p className="mt-1.5 text-xs leading-relaxed text-[#5B3E82]">
                        {lang === 'pl'
                          ? 'Po wgraniu tabeli zaznaczysz dokładnie te wiersze, które chcesz dodać — lub wyślesz je najpierw jako szkic do archiwum.'
                          : lang === 'ua'
                            ? 'Після завантаження таблиці ви галочками оберете потрібні позиції — або зможете завантажити їх спочатку в архів для перевірки.'
                            : 'После загрузки таблицы вы галочками выберете нужные позиции — или сможете загрузить их сначала в архив для проверки.'}
                      </p>
                    </div>
                  </div>
                </div>
                </div>
              </div>
            ) : (
              <>
                {/* Settings & Controls Bar */}
                <div className="space-y-3 border-b border-amber-900/15 bg-[#FAF0D7]/70 px-4 py-3 sm:px-5">
                  {/* Always-visible Workbook Sheets Bar (multi-tab .xlsx switcher OR clear single-sheet CSV warning) */}
                  {sheets.length > 1 ? (
                    <div className="flex flex-wrap items-center gap-1.5 rounded-2xl border-2 border-purple-300/80 bg-[#F8F1FF] px-3 py-2 shadow-xs">
                      <span className="mr-1 text-[11px] font-extrabold uppercase tracking-wide text-[#6B21A8]">
                        {lang === 'pl'
                          ? `Arkusze w pliku Excel (${sheets.length}):`
                          : lang === 'ua'
                            ? `Листи у файлі Excel (${sheets.length}):`
                            : `Листы в файле Excel (${sheets.length}):`}
                      </span>
                      {sheets.map((s, idx) => {
                        const isCurrent = idx === activeSheetIdx;
                        const flag = s.detectedCountry
                          ? getCountryByCode(s.detectedCountry).flag
                          : '📄';
                        const approxRows = Math.max(0, s.matrix.length - 1);
                        return (
                          <button
                            key={`${s.name}-${idx}`}
                            type="button"
                            disabled={importing || updatingChanged || archivingClosed}
                            onClick={() => handleSwitchSheet(idx)}
                            className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-extrabold transition-all ${
                              isCurrent
                                ? 'bg-gradient-to-r from-[#9333EA] to-[#7E22CE] text-white shadow-sm'
                                : 'border border-purple-200 bg-white text-[#3B1F60] hover:border-[#9333EA] hover:bg-[#F3E8FF]'
                            }`}
                          >
                            <span>{flag}</span>
                            <span>{s.name}</span>
                            <span
                              className={`rounded-md px-1.5 py-0.5 font-mono text-[10px] ${
                                isCurrent
                                  ? 'bg-white/20 text-white'
                                  : 'bg-purple-100 text-[#6B21A8]'
                              }`}
                            >
                              {approxRows}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-400/70 bg-amber-50/95 px-3 py-2 text-xs text-amber-950">
                      <div className="flex items-start gap-2">
                        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                        <span>
                          {/\.csv$|\.tsv$|\.txt$/i.test(fileName) ? (
                            lang === 'pl' ? (
                              <>
                                <strong>To jest plik CSV — zawiera tylko 1 arkusz («{activeSheet?.name}»).</strong>{' '}
                                Format CSV nie zapisuje innych zakładek (Czechy, Litwa, Niemcy). Aby wybierać arkusze tutaj, pobierz z Google Sheets plik <strong>Excel (.xlsx)</strong> albo zapisz osobny CSV dla zakładki Czechy / Litwa.
                              </>
                            ) : lang === 'ua' ? (
                              <>
                                <strong>Це файл CSV — у ньому лише 1 лист («{activeSheet?.name}»).</strong>{' '}
                                Формат CSV не зберігає інші вкладки (Чехія, Литва, Німеччина). Щоб обирати листи тут, скачайте з Google Таблиць файл <strong>Excel (.xlsx)</strong> (<em>Файл → Завантажити → Microsoft Excel .xlsx</em>) або окремо збережіть вкладку Чехія / Литва у CSV.
                              </>
                            ) : (
                              <>
                                <strong>Это файл CSV — в нём сохранён только 1 лист («{activeSheet?.name}»).</strong>{' '}
                                Формат CSV не хранит остальные вкладки (Чехия, Литва, Германия). Чтобы выбирать листы прямо здесь, скачайте таблицу как <strong>Excel (.xlsx)</strong> (<em>в Google Таблицах: Файл → Скачать → Microsoft Excel .xlsx</em>) или скачайте отдельно вкладку Чехия / Литва в CSV.
                              </>
                            )
                          ) : (
                            lang === 'pl' ? (
                              <>
                                W tym pliku Excel znaleziono <strong>1 arkusz</strong>: «{activeSheet?.name}».
                              </>
                            ) : lang === 'ua' ? (
                              <>
                                У цьому файлі Excel знайдено <strong>1 лист</strong>: «{activeSheet?.name}».
                              </>
                            ) : (
                              <>
                                В этом файле Excel найден <strong>1 лист</strong>: «{activeSheet?.name}».
                              </>
                            )
                          )}
                        </span>
                      </div>
                      <button
                        type="button"
                        disabled={importing}
                        onClick={() => fileInputRef.current?.click()}
                        className="shrink-0 rounded-lg border border-amber-500/70 bg-white px-2.5 py-1 text-[11px] font-extrabold text-amber-950 hover:bg-amber-100"
                      >
                        {lang === 'pl'
                          ? 'Wgraj .xlsx'
                          : lang === 'ua'
                            ? 'Завантажити .xlsx'
                            : 'Загрузить .xlsx'}
                      </button>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-2.5">
                    {/* Loaded file chip */}
                    <div className="inline-flex items-center gap-2 rounded-xl border border-emerald-400/60 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-900">
                      <FileSpreadsheet className="h-3.5 w-3.5 shrink-0 text-emerald-700" />
                      <span className="max-w-[200px] truncate">{fileName}</span>
                      <span className="rounded-md bg-emerald-200/80 px-1.5 py-0.5 font-mono text-[10px]">
                        {stats.actual} / {stats.total}
                      </span>
                      {lastSyncedTime && (
                        <span className="text-[10px] font-semibold text-emerald-700">
                          ({lastSyncedTime})
                        </span>
                      )}
                      <button
                        type="button"
                        disabled={importing || syncingGoogleSheet}
                        onClick={() => fileInputRef.current?.click()}
                        className="ml-1 underline decoration-emerald-600/60 hover:text-emerald-700"
                      >
                        {lang === 'pl' ? 'Plik' : lang === 'ua' ? 'Файл' : 'Файл'}
                      </button>
                      <button
                        type="button"
                        disabled={importing || syncingGoogleSheet}
                        onClick={() => {
                          setSheets([]);
                          setParseError(null);
                        }}
                        className="underline decoration-emerald-600/60 hover:text-emerald-700"
                      >
                        {lang === 'pl' ? 'Link' : lang === 'ua' ? 'Посилання' : 'Ссылка'}
                      </button>
                    </div>

                    {/* 1-click refresh from saved Google Sheets link */}
                    {googleSheetUrl.trim() && (
                      <button
                        type="button"
                        disabled={importing || updatingChanged || syncingGoogleSheet}
                        onClick={() => void handleSyncFromGoogleSheet()}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/60 bg-emerald-600 px-3 py-1.5 text-xs font-extrabold text-white shadow-xs hover:bg-emerald-700 disabled:opacity-60 whitespace-nowrap"
                      >
                        {syncingGoogleSheet ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <RefreshCw className="h-3.5 w-3.5" />
                        )}
                        <span>
                          {lang === 'pl'
                            ? 'Odśwież z Google Sheets'
                            : lang === 'ua'
                              ? 'Оновити з Google Таблиці'
                              : 'Обновить из Google Таблицы'}
                        </span>
                      </button>
                    )}

                    {parseError && (
                      <div className="flex w-full flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-300 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-800">
                        <div className="flex items-center gap-2">
                          <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                          <span>{parseError}</span>
                        </div>
                        {needsGoogleConnect && (
                          <GoogleConnectButton
                            loading={connectingGoogle}
                            disabled={syncingGoogleSheet}
                            onClick={() =>
                              void handleConnectGoogleSheets({
                                forceConsent: true,
                                autoLoadAfterConnect: true,
                              })
                            }
                            label={
                              lang === 'pl'
                                ? 'Połącz ponownie Google'
                                : lang === 'ua'
                                  ? 'Підключити Google ще раз'
                                  : 'Подключить Google ещё раз'
                            }
                          />
                        )}
                      </div>
                    )}

                    {/* Private Agency Tag */}
                    <label className="inline-flex items-center gap-1.5 rounded-xl border border-amber-900/20 bg-[#FFF8E6] px-2.5 py-1 text-xs font-bold text-[#2E1065]">
                      <Lock className="h-3.5 w-3.5 text-amber-700" />
                      <span className="text-[#6B4C8A]">
                        {lang === 'pl' ? 'Agencja:' : lang === 'ua' ? 'Агентство:' : 'Агентство:'}
                      </span>
                      <input
                        type="text"
                        value={agencyTag}
                        disabled={importing}
                        onChange={(e) => setAgencyTag(e.target.value)}
                        placeholder="ITeria"
                        className="w-28 bg-transparent font-extrabold text-[#2E1065] focus:outline-none"
                      />
                    </label>

                    {/* Default Import Status Toggle */}
                    <div className="inline-flex rounded-xl border border-amber-900/20 bg-[#FFF8E6] p-0.5 text-xs font-bold">
                      <button
                        type="button"
                        disabled={importing}
                        onClick={() => setDefaultStatus('active')}
                        className={`rounded-lg px-2.5 py-1 transition-colors ${
                          defaultStatus === 'active'
                            ? 'bg-emerald-600 text-white'
                            : 'text-[#5B3E82] hover:text-[#2E1065]'
                        }`}
                      >
                        {lang === 'pl'
                          ? 'Aktywne (na stronę)'
                          : lang === 'ua'
                            ? 'Активні (на вітрину)'
                            : 'Активные (на сайт)'}
                      </button>
                      <button
                        type="button"
                        disabled={importing}
                        onClick={() => setDefaultStatus('archived')}
                        className={`rounded-lg px-2.5 py-1 transition-colors ${
                          defaultStatus === 'archived'
                            ? 'bg-amber-600 text-white'
                            : 'text-[#5B3E82] hover:text-[#2E1065]'
                        }`}
                      >
                        {lang === 'pl'
                          ? 'Do archiwum (szkic)'
                          : lang === 'ua'
                            ? 'В архів (чернетка)'
                            : 'В архив (черновик)'}
                      </button>
                    </div>

                    {/* Checkboxes */}
                    <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-bold text-[#3B1F60]">
                      <input
                        type="checkbox"
                        checked={onlyActual}
                        onChange={(e) => setOnlyActual(e.target.checked)}
                        className="h-4 w-4 rounded border-amber-900/30 text-[#9333EA] focus:ring-[#9333EA]"
                      />
                      <span>
                        {lang === 'pl'
                          ? 'Tylko aktualne'
                          : lang === 'ua'
                            ? 'Тільки актуальні'
                            : 'Только актуальные'}
                      </span>
                    </label>

                    <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-bold text-[#3B1F60]">
                      <input
                        type="checkbox"
                        checked={hideDuplicates}
                        onChange={(e) => setHideDuplicates(e.target.checked)}
                        className="h-4 w-4 rounded border-amber-900/30 text-[#9333EA] focus:ring-[#9333EA]"
                      />
                      <span>
                        {lang === 'pl'
                          ? `Ukryj duplikaty (${stats.duplicates})`
                          : lang === 'ua'
                            ? `Сховати дублі (${stats.duplicates})`
                            : `Скрыть дубли (${stats.duplicates})`}
                      </span>
                    </label>

                    {/* Collapsible Column Mapping Button */}
                    {detectedSchema && detectedSchema.headers.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setShowColumnMapper((prev) => !prev)}
                        className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1 text-xs font-bold transition-colors ${
                          showColumnMapper || Object.keys(columnMapping).length > 0
                            ? 'border-[#9333EA] bg-[#F3E8FF] text-[#6B21A8]'
                            : 'border-amber-900/20 bg-[#FFF8E6] text-[#4A2B73] hover:border-[#C084FC] hover:bg-[#F3E8FF]'
                        }`}
                      >
                        <SlidersHorizontal className="h-3.5 w-3.5" />
                        <span>
                          {lang === 'pl'
                            ? 'Kolumny tabeli'
                            : lang === 'ua'
                              ? 'Колонки таблиці'
                              : 'Колонки таблицы'}
                        </span>
                        {Object.keys(columnMapping).length > 0 && (
                          <span className="rounded bg-[#9333EA] px-1 text-[10px] font-extrabold text-white">
                            {Object.keys(columnMapping).length}
                          </span>
                        )}
                        {showColumnMapper ? (
                          <ChevronUp className="h-3 w-3" />
                        ) : (
                          <ChevronDown className="h-3 w-3" />
                        )}
                      </button>
                    )}
                  </div>

                  {/* Collapsible Manual Column Mapper (for any agency spreadsheet format) */}
                  {showColumnMapper && detectedSchema && detectedSchema.headers.length > 0 && (
                    <div className="rounded-2xl border border-purple-300/80 bg-[#FFFDF7] p-3">
                      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                        <div className="text-xs font-extrabold text-[#2E1065]">
                          {lang === 'pl'
                            ? 'Dopasowanie kolumn (automatycznie wykryte — możesz zmienić ręcznie)'
                            : lang === 'ua'
                              ? 'Відповідність колонок (визначено автоматично — можна змінити вручну)'
                              : 'Сопоставление колонок (определено автоматически — можно поправить вручную)'}
                        </div>
                        {Object.keys(columnMapping).length > 0 && (
                          <button
                            type="button"
                            onClick={() => setColumnMapping({})}
                            className="rounded-lg border border-amber-900/20 bg-[#FAF0D7] px-2.5 py-1 text-[11px] font-bold text-[#5B3E82] hover:bg-[#F3E8FF]"
                          >
                            {lang === 'pl'
                              ? 'Resetuj auto'
                              : lang === 'ua'
                                ? 'Скинути авто'
                                : 'Сбросить авто'}
                          </button>
                        )}
                      </div>
                      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
                        {(
                          [
                            { key: 'title', label: 'Название вакансии', isPrivate: false },
                            { key: 'place', label: 'Место работы / Город', isPrivate: false },
                            { key: 'region', label: 'Регион (хаб)', isPrivate: false },
                            { key: 'salary', label: 'Ставка (витрина)', isPrivate: false },
                            { key: 'fullDesc', label: 'Полное описание', isPrivate: false },
                            { key: 'b2b', label: '🔒 Оплата партнеру / B2B', isPrivate: true },
                            { key: 'privateNote', label: '🔒 Примечание (CRM)', isPrivate: true },
                            { key: 'audience', label: 'Пол (М / Ж / П)', isPrivate: false },
                            { key: 'citizenships', label: 'Гражданство', isPrivate: false },
                            { key: 'housingType', label: 'Жильё', isPrivate: false },
                            { key: 'nightShifts', label: 'Ночные смены', isPrivate: false },
                            { key: 'hours', label: 'Кол-во часов', isPrivate: false },
                            { key: 'spots', label: 'Места', isPrivate: false },
                            { key: 'arrival', label: 'Выходы / Заезд', isPrivate: false },
                            { key: 'age', label: 'Возраст', isPrivate: false },
                          ] as { key: ColumnMappingKey; label: string; isPrivate: boolean }[]
                        ).map((field) => {
                          const effectiveIdx =
                            columnMapping[field.key] !== undefined
                              ? (columnMapping[field.key] as number)
                              : detectedSchema.mapping[field.key];
                          return (
                            <label
                              key={field.key}
                              className={`flex flex-col gap-1 rounded-xl border px-2 py-1.5 text-[11px] ${
                                field.isPrivate
                                  ? 'border-amber-300/80 bg-amber-50/70'
                                  : 'border-amber-900/15 bg-[#FFF9ED]'
                              }`}
                            >
                              <span
                                className={`truncate font-bold ${
                                  field.isPrivate ? 'text-amber-950' : 'text-[#4A2B73]'
                                }`}
                              >
                                {field.label}
                              </span>
                              <select
                                value={effectiveIdx}
                                onChange={(e) => {
                                  const nextVal = parseInt(e.target.value, 10);
                                  setColumnMapping((prev) => ({
                                    ...prev,
                                    [field.key]: nextVal,
                                  }));
                                }}
                                className="w-full rounded-lg border border-amber-900/20 bg-white px-1.5 py-1 text-[11px] font-semibold text-[#2E1065] focus:border-[#9333EA] focus:outline-none"
                              >
                                <option value={-1}>— Нет в таблице —</option>
                                {detectedSchema.headers.map((h) => (
                                  <option key={h.index} value={h.index}>
                                    {h.index + 1}. {h.label}
                                  </option>
                                ))}
                              </select>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Quick Selection + Search Row */}
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative min-w-[200px] flex-1">
                      <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#6B4C8A]" />
                      <input
                        type="text"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder={
                          lang === 'pl'
                            ? 'Szukaj po nazwie, mieście, firmie, ID...'
                            : lang === 'ua'
                              ? 'Пошук за назвою, містом, компанією, ID...'
                              : 'Поиск по названию, городу, компании, ID...'
                        }
                        className="w-full rounded-xl border border-amber-900/20 bg-[#FFF8E6] py-1.5 pl-8 pr-3 text-xs font-semibold text-[#2E1065] placeholder:text-[#8E73A8] focus:border-[#9333EA] focus:outline-none"
                      />
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        disabled={importing || visibleRows.length === 0}
                        onClick={() => selectFirstN(1)}
                        className="rounded-xl border border-purple-300 bg-purple-100/90 px-3 py-1.5 text-xs font-extrabold text-[#6B21A8] hover:bg-purple-200/80 disabled:opacity-50"
                      >
                        {lang === 'pl'
                          ? '1 próbna'
                          : lang === 'ua'
                            ? 'Вибрати 1 пробну'
                            : 'Выбрать 1 пробную'}
                      </button>
                      <button
                        type="button"
                        disabled={importing || visibleRows.length === 0}
                        onClick={() => selectFirstN(10)}
                        className="rounded-xl border border-purple-300 bg-[#F3E8FF] px-3 py-1.5 text-xs font-extrabold text-[#7E22CE] hover:bg-purple-200/70 disabled:opacity-50"
                      >
                        {lang === 'pl'
                          ? 'Pierwsze 10'
                          : lang === 'ua'
                            ? 'Перші 10'
                            : 'Первые 10'}
                      </button>
                      <button
                        type="button"
                        disabled={importing || visibleRows.length === 0}
                        onClick={selectAllVisible}
                        className="rounded-xl border border-amber-900/20 bg-[#FFF8E6] px-3 py-1.5 text-xs font-bold text-[#3B1F60] hover:bg-[#F3E8FF] disabled:opacity-50"
                      >
                        {lang === 'pl'
                          ? `Wszystkie (${visibleRows.length})`
                          : lang === 'ua'
                            ? `Усі показані (${visibleRows.length})`
                            : `Все показанные (${visibleRows.length})`}
                      </button>
                      {selectedKeys.size > 0 && (
                        <button
                          type="button"
                          disabled={importing}
                          onClick={clearSelection}
                          className="rounded-xl border border-rose-300/70 bg-rose-50 px-2.5 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-100 disabled:opacity-50"
                        >
                          {lang === 'pl' ? 'Odznacz' : lang === 'ua' ? 'Зняти все' : 'Снять все'}
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Quick Citizenship Filter Buttons inside Import Modal */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="mr-1 text-[11px] font-extrabold text-[#4A2B73]">
                      {lang === 'pl'
                        ? '🛂 Obywatelstwa w pliku:'
                        : lang === 'ua'
                          ? '🛂 Приймають громадян:'
                          : '🛂 Принимаемые гражданства:'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setCitizenshipFilter('')}
                      className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1 text-[11px] font-bold transition-colors whitespace-nowrap ${
                        citizenshipFilter === ''
                          ? 'border-[#9333EA] bg-[#9333EA] text-white'
                          : 'border-amber-900/20 bg-[#FFF8E6] text-[#3B1F60] hover:border-[#C084FC] hover:bg-[#F3E8FF]'
                      }`}
                    >
                      <span>{lang === 'pl' ? 'Wszystkie' : lang === 'ua' ? 'Усі' : 'Все'}</span>
                      <span
                        className={`rounded px-1 font-mono text-[10px] ${
                          citizenshipFilter === ''
                            ? 'bg-white/20 text-white'
                            : 'bg-purple-100 text-[#6B21A8]'
                        }`}
                      >
                        {baseFilteredRows.length}
                      </span>
                    </button>
                    {CITIZENSHIP_OPTIONS.map((opt) => {
                      const active = citizenshipFilter === opt.code;
                      const count = importCitizenshipCounts.counts[opt.code] || 0;
                      return (
                        <button
                          key={opt.code}
                          type="button"
                          onClick={() => setCitizenshipFilter(active ? '' : opt.code)}
                          className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1 text-[11px] font-bold transition-colors whitespace-nowrap ${
                            active
                              ? 'border-[#9333EA] bg-[#9333EA] text-white'
                              : 'border-amber-900/20 bg-[#FFF8E6] text-[#3B1F60] hover:border-[#C084FC] hover:bg-[#F3E8FF]'
                          }`}
                        >
                          <span>
                            {opt.flag} {opt.label[lang]}
                          </span>
                          <span
                            className={`rounded px-1 font-mono text-[10px] ${
                              active
                                ? 'bg-white/20 text-white'
                                : 'bg-purple-100 text-[#6B21A8]'
                            }`}
                          >
                            {count}
                          </span>
                        </button>
                      );
                    })}
                    {importCitizenshipCounts.unspecified > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          setCitizenshipFilter(
                            citizenshipFilter === 'UNSPECIFIED' ? '' : 'UNSPECIFIED'
                          )
                        }
                        className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1 text-[11px] font-bold transition-colors whitespace-nowrap ${
                          citizenshipFilter === 'UNSPECIFIED'
                            ? 'border-amber-700 bg-amber-700 text-white'
                            : 'border-amber-400/70 bg-amber-50 text-amber-950 hover:bg-amber-100'
                        }`}
                      >
                        <span>
                          ❓ {lang === 'pl' ? 'Nie podano' : lang === 'ua' ? 'Не вказано' : 'Не указано'}
                        </span>
                        <span
                          className={`rounded px-1 font-mono text-[10px] ${
                            citizenshipFilter === 'UNSPECIFIED'
                              ? 'bg-white/20 text-white'
                              : 'bg-amber-200/80 text-amber-950'
                          }`}
                        >
                          {importCitizenshipCounts.unspecified}
                        </span>
                      </button>
                    )}
                  </div>

                  {/* Smart Table Reconciliation Strip (compares uploaded file vs CRM vacancies) */}
                  {(reconciliation.agencyActiveCount > 0 ||
                    reconciliation.newActualRows.length > 0 ||
                    reconciliation.changedEntries.length > 0) && (
                    <div className="rounded-2xl border border-purple-300/80 bg-[#F8F1FF]/90 p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="inline-flex items-center gap-1.5 font-extrabold text-[#2E1065]">
                            <RefreshCw className="h-3.5 w-3.5 text-[#9333EA]" />
                            <span>
                              {lang === 'pl'
                                ? `Porównanie z bazą CRM (${agencyTag.trim() || 'ITeria'}):`
                                : lang === 'ua'
                                  ? `Звірка з базою CRM (${agencyTag.trim() || 'ITeria'}):`
                                  : `Умная сверка с CRM (${agencyTag.trim() || 'ITeria'}):`}
                            </span>
                          </span>
                          <span className="rounded-lg border border-emerald-300 bg-emerald-50 px-2 py-0.5 font-bold text-emerald-900">
                            ✨ {lang === 'pl' ? 'Nowe' : lang === 'ua' ? 'Нові' : 'Новые'}:{' '}
                            <strong className="font-mono">{reconciliation.newActualRows.length}</strong>
                          </span>
                          {reconciliation.changedEntries.length > 0 && (
                            <span className="rounded-lg border border-amber-400 bg-amber-50 px-2 py-0.5 font-extrabold text-amber-950">
                              ✏️ {lang === 'pl' ? 'Zmienione' : lang === 'ua' ? 'Оновилися' : 'Обновились'}:{' '}
                              <strong className="font-mono">{reconciliation.changedEntries.length}</strong>
                            </span>
                          )}
                          <span className="rounded-lg border border-purple-200 bg-white px-2 py-0.5 font-bold text-[#5B3E82]">
                            ✓ {lang === 'pl' ? 'Już w CRM' : lang === 'ua' ? 'Уже в CRM' : 'Уже в CRM'}:{' '}
                            <strong className="font-mono">{reconciliation.alreadyInCrmActual}</strong>
                          </span>
                          {reconciliation.closedVacancies.length > 0 && (
                            <span className="rounded-lg border border-rose-300 bg-rose-50 px-2 py-0.5 font-extrabold text-rose-900">
                              📦 {lang === 'pl' ? 'Zamknięte / brak w tabeli' : lang === 'ua' ? 'Зникли / закрилися' : 'Закрылись / нет в файле'}:{' '}
                              <strong className="font-mono">{reconciliation.closedVacancies.length}</strong>
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          {reconciliation.newActualRows.length > 0 && (
                            <button
                              type="button"
                              disabled={importing || updatingChanged}
                              onClick={handleSelectAllNew}
                              className="inline-flex items-center gap-1 rounded-xl border border-emerald-400/70 bg-emerald-50 px-2.5 py-1 text-[11px] font-extrabold text-emerald-900 hover:bg-emerald-100 disabled:opacity-50"
                            >
                              <Sparkles className="h-3 w-3" />
                              <span>
                                {lang === 'pl'
                                  ? `Zaznacz nowe (${reconciliation.newActualRows.length})`
                                  : lang === 'ua'
                                    ? `Обрати всі нові (${reconciliation.newActualRows.length})`
                                    : `Выбрать все новые (${reconciliation.newActualRows.length})`}
                              </span>
                            </button>
                          )}

                          {reconciliation.changedEntries.length > 0 && (
                            <>
                              <button
                                type="button"
                                onClick={() => setShowChangedList((prev) => !prev)}
                                className="inline-flex items-center gap-1 rounded-xl border border-amber-400/70 bg-white px-2.5 py-1 text-[11px] font-bold text-amber-900 hover:bg-amber-50"
                              >
                                <span>
                                  {lang === 'pl'
                                    ? 'Co się zmieniło'
                                    : lang === 'ua'
                                      ? 'Що змінилося'
                                      : 'Что изменилось'}
                                </span>
                                {showChangedList ? (
                                  <ChevronUp className="h-3 w-3" />
                                ) : (
                                  <ChevronDown className="h-3 w-3" />
                                )}
                              </button>
                              <button
                                type="button"
                                disabled={updatingChanged || importing || archivingClosed}
                                onClick={() => void handleUpdateChangedVacancies()}
                                className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-3 py-1 text-[11px] font-extrabold text-white shadow-xs hover:bg-amber-700 disabled:opacity-60"
                              >
                                {updatingChanged ? (
                                  <Loader2 className="h-3 w-3 animate-spin" />
                                ) : (
                                  <Pencil className="h-3 w-3" />
                                )}
                                <span>
                                  {lang === 'pl'
                                    ? `Aktualizuj zmienione (${reconciliation.changedEntries.length})`
                                    : lang === 'ua'
                                      ? `Оновити змінені (${reconciliation.changedEntries.length})`
                                      : `Обновить изменившиеся (${reconciliation.changedEntries.length})`}
                                </span>
                              </button>
                            </>
                          )}

                          {reconciliation.closedVacancies.length > 0 && onArchiveVacancy && (
                            <>
                              <button
                                type="button"
                                onClick={() => setShowClosedList((prev) => !prev)}
                                className="inline-flex items-center gap-1 rounded-xl border border-amber-900/20 bg-white px-2.5 py-1 text-[11px] font-bold text-[#5B3E82] hover:bg-[#FAF0D7]"
                              >
                                <span>
                                  {lang === 'pl' ? 'Lista' : lang === 'ua' ? 'Список' : 'Какие именно'}
                                </span>
                                {showClosedList ? (
                                  <ChevronUp className="h-3 w-3" />
                                ) : (
                                  <ChevronDown className="h-3 w-3" />
                                )}
                              </button>
                              <button
                                type="button"
                                disabled={archivingClosed || importing || updatingChanged}
                                onClick={() => void handleArchiveClosedVacancies()}
                                className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-3 py-1 text-[11px] font-extrabold text-white shadow-xs hover:bg-rose-700 disabled:opacity-60"
                              >
                                {archivingClosed ? (
                                  <Loader2 className="h-3 w-3 animate-spin" />
                                ) : (
                                  <Archive className="h-3 w-3" />
                                )}
                                <span>
                                  {lang === 'pl'
                                    ? `Archiwizuj zamknięte (${reconciliation.closedVacancies.length})`
                                    : lang === 'ua'
                                      ? `В архів закриті (${reconciliation.closedVacancies.length})`
                                      : `В архив закрытые (${reconciliation.closedVacancies.length})`}
                                </span>
                              </button>
                            </>
                          )}
                        </div>
                      </div>

                      {showChangedList && reconciliation.changedEntries.length > 0 && (
                        <div className="mt-2.5 max-h-40 overflow-y-auto rounded-xl border border-amber-300 bg-white/95 p-2.5 text-xs">
                          <p className="mb-1.5 text-[11px] font-bold text-amber-900">
                            {lang === 'pl'
                              ? 'W tych ofertach z CRM zmieniły się warunki w nowym pliku (zaktualizują się bez tworzenia duplikatów i z zachowaniem linków):'
                              : lang === 'ua'
                                ? 'У цих вакансіях із CRM змінилися умови в новому файлі (оновляться без дублів і зі збереженням посилань):'
                                : 'В этих вакансиях из CRM изменились условия в новом файле (обновятся без дублей и с сохранением ссылок):'}
                          </p>
                          <div className="space-y-1.5">
                            {reconciliation.changedEntries.map((entry) => (
                              <button
                                key={entry.existing.id}
                                type="button"
                                onClick={() => setPreviewKey(entry.parsed.rowKey)}
                                className="flex w-full flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200/80 bg-amber-50/70 px-2.5 py-1.5 text-left hover:bg-amber-100/70"
                              >
                                <span className="font-bold text-[#2E1065]">
                                  {entry.existing.title.ru}
                                  <span className="ml-1.5 font-normal text-[#6B4C8A]">
                                    ({entry.parsed.resolvedCityLabel})
                                  </span>
                                </span>
                                <span className="flex flex-wrap items-center gap-1">
                                  {entry.salaryDiff && (
                                    <span className="rounded-md bg-white px-1.5 py-0.5 font-mono text-[10px] font-bold text-emerald-800 border border-emerald-200">
                                      {entry.salaryDiff}
                                    </span>
                                  )}
                                  {entry.changes.map((chg) => (
                                    <span
                                      key={chg}
                                      className="rounded-md bg-amber-200/80 px-1.5 py-0.5 text-[10px] font-extrabold text-amber-950"
                                    >
                                      {chg}
                                    </span>
                                  ))}
                                </span>
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      {showClosedList && reconciliation.closedVacancies.length > 0 && (
                        <div className="mt-2.5 max-h-32 overflow-y-auto rounded-xl border border-rose-200 bg-white/90 p-2.5 text-xs">
                          <p className="mb-1.5 text-[11px] font-bold text-rose-800">
                            {lang === 'pl'
                              ? 'Te aktywne oferty agencji nie występują już jako aktualne w nowym pliku:'
                              : lang === 'ua'
                                ? 'Ці активні вакансії агентства більше не вказані як актуальні у новому файлі:'
                                : 'Эти активные вакансии агентства пропали или отмечены неактуальными в новом файле:'}
                          </p>
                          <div className="flex flex-wrap gap-1.5">
                            {reconciliation.closedVacancies.map((cv) => {
                              const cObj = cities.find((c) => c.id === cv.cityId);
                              return (
                                <span
                                  key={cv.id}
                                  className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2 py-0.5 text-[11px] font-bold text-rose-950"
                                >
                                  <span>{cv.title.ru}</span>
                                  {cObj && (
                                    <span className="text-rose-700">({cObj.name.ru})</span>
                                  )}
                                </span>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Result Banner */}
                  {importResult && (
                    <div
                      className={`flex flex-wrap items-center justify-between gap-2 rounded-2xl border px-4 py-2.5 text-xs font-bold ${
                        importResult.failed.length === 0
                          ? 'border-emerald-400/70 bg-emerald-50 text-emerald-900'
                          : 'border-amber-400/80 bg-amber-50 text-amber-950'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
                        <span>
                          {lang === 'pl'
                            ? `Zapisano w CRM: ${importResult.imported}.`
                            : lang === 'ua'
                              ? `Збережено в CRM: ${importResult.imported}.`
                              : `Сохранено в CRM: ${importResult.imported}.`}
                          {importResult.addedCities.length > 0 &&
                            ` (+ города: ${importResult.addedCities.join(', ')})`}
                          {importResult.failed.length > 0 &&
                            ` Ошибок: ${importResult.failed.length} (${importResult.failed[0].reason})`}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={handleClose}
                        className="rounded-lg bg-emerald-700 px-3 py-1 text-white hover:bg-emerald-800"
                      >
                        {lang === 'pl'
                          ? 'Przejdź do ofert'
                          : lang === 'ua'
                            ? 'Перейти до вакансій'
                            : 'Перейти к вакансиям'}
                      </button>
                    </div>
                  )}
                </div>

                {/* Split View: Selectable Rows + Live Public/Private Preview */}
                <div className="grid min-h-0 flex-1 grid-cols-1 divide-y divide-amber-900/15 lg:grid-cols-12 lg:divide-x lg:divide-y-0">
                  {/* Left Pane: Selectable Table Rows */}
                  <div className="flex min-h-0 flex-col overflow-y-auto p-3 lg:col-span-7">
                    {visibleRows.length === 0 ? (
                      <div className="flex flex-1 flex-col items-center justify-center gap-2.5 px-4 py-12 text-center text-sm text-[#6B4C8A]">
                        {parsedRows.length > 0 && hideDuplicates && stats.duplicates > 0 ? (
                          <>
                            <p className="font-extrabold text-[#2E1065]">
                              {lang === 'pl'
                                ? `Wszystkie oferty z tego arkusza są już w CRM (${stats.duplicates}).`
                                : lang === 'ua'
                                  ? `Усі вакансії з цієї вкладки вже є в CRM (${stats.duplicates}).`
                                  : `Все вакансии с этой вкладки уже добавлены в CRM (${stats.duplicates}).`}
                            </p>
                            {sheets.length > 1 && (
                              <p className="max-w-md text-xs text-[#6B4C8A]">
                                {lang === 'pl'
                                  ? 'Kliknij zakładkę innego kraju powyżej (np. Czechy lub Litwa), aby wgrać nowe oferty.'
                                  : lang === 'ua'
                                    ? 'Натисніть вкладку іншої країни зверху (наприклад, Чехія або Литва), щоб завантажити нові вакансії.'
                                    : 'Нажмите на вкладку другой страны сверху (например, Чехия или Литва), чтобы загрузить новые вакансии.'}
                              </p>
                            )}
                            <button
                              type="button"
                              onClick={() => setHideDuplicates(false)}
                              className="rounded-xl border border-purple-300 bg-purple-50 px-3 py-1.5 text-xs font-bold text-[#6B21A8] hover:bg-purple-100"
                            >
                              {lang === 'pl'
                                ? 'Pokaż również istniejące'
                                : lang === 'ua'
                                  ? 'Показати вже додані'
                                  : 'Показать уже добавленные'}
                            </button>
                          </>
                        ) : parsedRows.length > 0 && onlyActual && stats.actual === 0 ? (
                          <>
                            <p className="font-extrabold text-[#2E1065]">
                              {lang === 'pl'
                                ? 'Wszystkie wiersze na tym arkuszu są oznaczone jako nieaktualne.'
                                : lang === 'ua'
                                  ? 'Усі рядки на цій вкладці позначені як неактуальні.'
                                  : 'Все строки на этой вкладке отмечены как неактуальные.'}
                            </p>
                            <button
                              type="button"
                              onClick={() => setOnlyActual(false)}
                              className="rounded-xl border border-purple-300 bg-purple-50 px-3 py-1.5 text-xs font-bold text-[#6B21A8] hover:bg-purple-100"
                            >
                              {lang === 'pl'
                                ? 'Pokaż wszystkie wiersze'
                                : lang === 'ua'
                                  ? 'Показати всі рядки'
                                  : 'Показать все строки'}
                            </button>
                          </>
                        ) : (
                          <>
                            <p className="font-bold">
                              {lang === 'pl'
                                ? 'Brak wierszy pasujących do filtrów'
                                : lang === 'ua'
                                  ? 'Немає рядків за обраними фільтрами'
                                  : 'Нет строк по выбранным фильтрам'}
                            </p>
                            {parsedRows.length === 0 && rawMatrix && rawMatrix[0] && (
                              <p className="max-w-md text-xs text-[#6B4C8A]">
                                {lang === 'pl'
                                  ? `Kolumny arkusza: ${rawMatrix[0].filter(Boolean).slice(0, 6).join(', ')}`
                                  : `Столбцы листа: ${rawMatrix[0].filter(Boolean).slice(0, 6).join(', ')}`}
                              </p>
                            )}
                          </>
                        )}
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {visibleRows.map((row) => {
                          const isChecked = selectedKeys.has(row.rowKey);
                          const isImported = importedKeys.has(row.rowKey);
                          const isPreviewed = previewItem?.rowKey === row.rowKey;
                          const citText = formatAcceptedCitizenships(
                            row.vacancy.acceptedCitizenships,
                            row.vacancy.acceptedCitizenshipOther,
                            lang
                          );

                          return (
                            <div
                              key={row.rowKey}
                              onClick={() => setPreviewKey(row.rowKey)}
                              className={`group flex cursor-pointer items-start gap-3 rounded-2xl border p-3 transition-all ${
                                isPreviewed
                                  ? 'border-[#9333EA] bg-[#F8F1FF] shadow-xs'
                                  : isChecked
                                    ? 'border-purple-300 bg-[#FFFDF7]'
                                    : 'border-amber-900/15 bg-[#FFFDF7]/80 hover:border-purple-300/70'
                              } ${isImported ? 'opacity-60' : ''}`}
                            >
                              {/* Checkbox */}
                              <button
                                type="button"
                                disabled={importing || isImported}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  toggleRowSelection(row.rowKey);
                                }}
                                className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-colors ${
                                  isImported
                                    ? 'border-emerald-500 bg-emerald-500 text-white'
                                    : isChecked
                                      ? 'border-[#9333EA] bg-[#9333EA] text-white'
                                      : 'border-amber-900/35 bg-white hover:border-[#9333EA]'
                                }`}
                                aria-label="Select row"
                              >
                                {(isChecked || isImported) && <Check className="h-3.5 w-3.5" />}
                              </button>

                              {/* Row Content */}
                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="rounded bg-amber-900/10 px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#5B3E82]">
                                    #{row.sourceRowId}
                                  </span>
                                  <h4 className="text-sm font-extrabold text-[#2E1065]">
                                    {row.vacancy.title.ru}
                                  </h4>
                                  {row.isUrgent && (
                                    <span className="rounded-md bg-rose-100 px-1.5 py-0.5 text-[10px] font-extrabold text-rose-800">
                                      🔥 Срочно
                                    </span>
                                  )}
                                  {!row.isActual && (
                                    <span className="rounded-md bg-stone-200 px-1.5 py-0.5 text-[10px] font-bold text-stone-700">
                                      Не актуально
                                    </span>
                                  )}
                                  {row.isDuplicate && (
                                    <span className="rounded-md bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-900">
                                      Уже в CRM
                                    </span>
                                  )}
                                  {isImported && (
                                    <span className="rounded-md bg-emerald-100 px-1.5 py-0.5 text-[10px] font-extrabold text-emerald-800">
                                      ✓ Добавлено
                                    </span>
                                  )}
                                </div>

                                <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#5B3E82]">
                                  <span className="inline-flex items-center gap-1 font-bold text-[#2E1065]">
                                    <span>{getCountryByCode(row.countryCode).flag}</span>
                                    <MapPin className="h-3 w-3 text-[#9333EA]" />
                                    {row.resolvedCityLabel}
                                    {row.suggestedNewCity && (
                                      <span className="rounded bg-purple-100 px-1 text-[10px] font-bold text-[#7E22CE]">
                                        +город
                                      </span>
                                    )}
                                  </span>
                                  <span className="font-extrabold text-emerald-800">
                                    {row.vacancy.salary.ru}
                                  </span>
                                  {row.vacancy.spotsLeft !== null && row.vacancy.spotsLeft !== undefined && (
                                    <span className="inline-flex items-center gap-1 text-[#6B4C8A]">
                                      <Users className="h-3 w-3" />
                                      {row.vacancy.spotsLeft} мест
                                    </span>
                                  )}
                                  {citText && (
                                    <span
                                      title={citText}
                                      className="inline-flex max-w-[260px] items-center gap-1 truncate rounded-md border border-purple-300/80 bg-[#F3E8FF] px-1.5 py-0.5 text-[11px] font-bold text-[#6B21A8]"
                                    >
                                      🛂 {citText}
                                    </span>
                                  )}
                                </div>

                                {/* Strictly Private CRM Row Preview Strip */}
                                <div className="mt-2 flex flex-wrap items-center gap-1.5 rounded-lg border border-amber-300/70 bg-amber-50/80 px-2 py-1 text-[11px] font-semibold text-amber-950">
                                  <Lock className="h-3 w-3 shrink-0 text-amber-700" />
                                  <span className="truncate font-bold">
                                    {row.privateNote.factoryName}
                                  </span>
                                  {row.rawB2B && (
                                    <span className="rounded bg-amber-200/80 px-1.5 py-0.2 font-mono text-[10px] font-extrabold text-amber-950">
                                      B2B: {row.rawB2B.replace(/\s+/g, ' ').slice(0, 36)}
                                    </span>
                                  )}
                                  {row.privateNote.maxAgeLimit && (
                                    <span className="text-[10px] text-amber-900">
                                      · до {row.privateNote.maxAgeLimit} лет
                                    </span>
                                  )}
                                </div>
                              </div>

                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setPreviewKey(row.rowKey);
                                }}
                                className={`shrink-0 rounded-xl border px-2.5 py-1.5 text-xs font-bold transition-colors ${
                                  isPreviewed
                                    ? 'border-[#9333EA] bg-[#9333EA] text-white'
                                    : 'border-amber-900/20 bg-[#FAF0D7] text-[#5B3E82] hover:bg-[#F3E8FF]'
                                }`}
                                title="Предпросмотр"
                              >
                                <Eye className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Right Pane: Live Public vs Private Card Preview */}
                  <div className="flex min-h-0 flex-col overflow-y-auto bg-[#FFFBF2] p-4 lg:col-span-5">
                    {!previewItem ? (
                      <div className="flex flex-1 items-center justify-center text-xs text-[#6B4C8A]">
                        Выберите строку слева для предпросмотра
                      </div>
                    ) : (
                      <div className="space-y-4">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-extrabold uppercase tracking-wider text-[#6B4C8A]">
                            {lang === 'pl'
                              ? 'Podgląd karty oferty'
                              : lang === 'ua'
                                ? 'Попередній перегляд картки'
                                : 'Предпросмотр карточки'}
                          </span>
                          <span className="font-mono text-xs font-bold text-[#6B4C8A]">
                            Строка #{previewItem.sourceRowId}
                          </span>
                        </div>

                        {/* Section 1: Private CRM Block */}
                        <div className="rounded-2xl border border-amber-400/70 bg-amber-50/90 p-3.5">
                          <div className="flex items-center gap-1.5 text-xs font-extrabold text-amber-950">
                            <Lock className="h-3.5 w-3.5 text-amber-700" />
                            <span>
                              {lang === 'pl'
                                ? 'TYLKO W CRM (ukryte przed kandydatami)'
                                : lang === 'ua'
                                  ? 'ЛИШЕ В CRM (приховано від кандидатів)'
                                  : 'ТОЛЬКО В CRM (скрыто от клиентов)'}
                            </span>
                          </div>
                          <div className="mt-2 space-y-1.5 text-xs text-amber-950">
                            <div className="flex items-start gap-1.5">
                              <Building2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-700" />
                              <span>
                                <strong>Агентство / Завод:</strong> {previewItem.privateNote.factoryName}
                              </span>
                            </div>
                            {previewItem.privateNote.maxAgeLimit && (
                              <div>
                                <strong>Возрастной лимит:</strong> до{' '}
                                {previewItem.privateNote.maxAgeLimit} лет
                              </div>
                            )}
                            <pre className="whitespace-pre-wrap rounded-xl border border-amber-300/70 bg-white/80 p-2.5 font-sans text-[11px] leading-relaxed text-amber-950">
                              {previewItem.privateNote.note}
                            </pre>
                          </div>
                        </div>

                        {/* Section 2: Public Storefront Card Preview */}
                        <div className="rounded-2xl border border-purple-300/70 bg-white p-4 shadow-xs">
                          <div className="mb-2 flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1 rounded-md bg-emerald-100 px-2 py-0.5 text-[10px] font-extrabold text-emerald-900">
                              <ShieldCheck className="h-3 w-3" />
                              Витрина сайта (видят кандидаты)
                            </span>
                            <span className="rounded-md bg-purple-100 px-2 py-0.5 text-[10px] font-bold text-[#6B21A8]">
                              {getCategoryLabel(previewItem.vacancy.categoryId)}
                            </span>
                          </div>

                          <h3 className="text-base font-extrabold leading-snug text-[#2E1065]">
                            {previewItem.vacancy.title.ru}
                          </h3>

                          <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                            <span className="inline-flex items-center gap-1 rounded-lg bg-[#FAF0D7] px-2 py-1 font-bold text-[#2E1065]">
                              <span>{getCountryByCode(previewItem.countryCode).flag}</span>
                              <MapPin className="h-3.5 w-3.5 text-[#9333EA]" />
                              {previewItem.resolvedCityLabel}
                            </span>
                            <span className="rounded-lg bg-emerald-100 px-2.5 py-1 font-extrabold text-emerald-900">
                              {previewItem.vacancy.salary.ru}
                            </span>
                            {previewItem.vacancy.nextArrivalDate && (
                              <span className="inline-flex items-center gap-1 rounded-lg bg-purple-50 px-2 py-1 font-bold text-[#5B3E82]">
                                <Calendar className="h-3.5 w-3.5 text-[#9333EA]" />
                                {formatDayMonth(previewItem.vacancy.nextArrivalDate, lang)}
                              </span>
                            )}
                          </div>

                          {/* Quick Inline Salary Editor (especially handy for WAG sheets without public salary column) */}
                          <div className="mt-3 rounded-xl border border-emerald-300/70 bg-emerald-50/60 p-2.5">
                            <div className="mb-1 flex items-center justify-between gap-2">
                              <label className="flex items-center gap-1 text-[11px] font-extrabold text-emerald-950">
                                <Pencil className="h-3 w-3 text-emerald-700" />
                                <span>
                                  {lang === 'pl'
                                    ? 'Stawka na stronie (możesz dopisać przed importem)'
                                    : lang === 'ua'
                                      ? 'Ставка для кандидата (можна вписати перед імпортом)'
                                      : 'Ставка для кандидата (можно вписать перед импортом)'}
                                </span>
                              </label>
                              {rowOverrides[previewItem.rowKey]?.salary !== undefined && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setRowOverrides((prev) => {
                                      const cur = { ...(prev[previewItem.rowKey] || {}) };
                                      delete cur.salary;
                                      const next = { ...prev };
                                      if (Object.keys(cur).length === 0) delete next[previewItem.rowKey];
                                      else next[previewItem.rowKey] = cur;
                                      return next;
                                    })
                                  }
                                  className="text-[10px] font-bold text-emerald-800 underline hover:text-emerald-950"
                                >
                                  Сбросить
                                </button>
                              )}
                            </div>
                            <input
                              type="text"
                              value={
                                rowOverrides[previewItem.rowKey]?.salary !== undefined
                                  ? rowOverrides[previewItem.rowKey].salary
                                  : previewItem.vacancy.salary.ru
                              }
                              onChange={(e) => {
                                const val = e.target.value;
                                setRowOverrides((prev) => ({
                                  ...prev,
                                  [previewItem.rowKey]: {
                                    ...prev[previewItem.rowKey],
                                    salary: val,
                                  },
                                }));
                              }}
                              placeholder="Например: 28–30 зл/час нетто"
                              className="w-full rounded-lg border border-emerald-400/60 bg-white px-2.5 py-1.5 text-xs font-extrabold text-emerald-950 placeholder:font-normal placeholder:text-emerald-700/60 focus:border-[#9333EA] focus:outline-none"
                            />
                            {previewItem.vacancy.salary.ru === 'Уточняйте у рекрутера' && (
                              <p className="mt-1 text-[10px] font-semibold text-emerald-900/80">
                                В этой таблице нет колонки со ставкой — можно оставить «Уточняйте у рекрутера» или вписать точную ставку прямо здесь.
                              </p>
                            )}
                          </div>

                          {/* Tags & Conditions */}
                          <div className="mt-3 flex flex-wrap gap-1.5">
                            {previewItem.vacancy.tags.map((tag) => (
                              <span
                                key={tag}
                                className="rounded-lg border border-purple-200 bg-[#F8F4FF] px-2 py-0.5 text-[11px] font-bold text-[#6B21A8]"
                              >
                                {dict.tags[tag]}
                              </span>
                            ))}
                            <span className="rounded-lg border border-amber-900/15 bg-[#FAF0D7]/70 px-2 py-0.5 text-[11px] font-semibold text-[#5B3E82]">
                              {shiftLabel(previewItem.vacancy.shiftType)}
                            </span>
                            <span className="rounded-lg border border-amber-900/15 bg-[#FAF0D7]/70 px-2 py-0.5 text-[11px] font-semibold text-[#5B3E82]">
                              {tempLabel(previewItem.vacancy.temperatureType)}
                            </span>
                            <span className="rounded-lg border border-amber-900/15 bg-[#FAF0D7]/70 px-2 py-0.5 text-[11px] font-semibold text-[#5B3E82]">
                              {polishLabel(previewItem.vacancy.polishRequirement)}
                            </span>
                            {previewItem.vacancy.requiresSanepid && (
                              <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-900">
                                <Stethoscope className="h-3 w-3" />
                                Санкнижка
                              </span>
                            )}
                          </div>

                          {/* Citizenships */}
                          {previewItem.vacancy.acceptedCitizenships &&
                            previewItem.vacancy.acceptedCitizenships.length > 0 && (
                              <div className="mt-2.5 text-xs text-[#5B3E82]">
                                <strong>Гражданства:</strong>{' '}
                                {formatAcceptedCitizenships(
                                  previewItem.vacancy.acceptedCitizenships,
                                  previewItem.vacancy.acceptedCitizenshipOther,
                                  lang
                                )}
                              </div>
                            )}

                          {/* Short description */}
                          {previewItem.vacancy.shortDescription.ru && (
                            <p className="mt-3 rounded-xl bg-[#FAF0D7]/60 p-2.5 text-xs font-semibold leading-relaxed text-[#3B1F60]">
                              {previewItem.vacancy.shortDescription.ru}
                            </p>
                          )}

                          {/* Editable Full description */}
                          <div className="mt-3">
                            <div className="mb-1 flex items-center justify-between gap-2">
                              <span className="text-[11px] font-bold uppercase tracking-wide text-[#6B4C8A]">
                                Полное описание для кандидата
                              </span>
                              {rowOverrides[previewItem.rowKey]?.fullDescription !== undefined && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setRowOverrides((prev) => {
                                      const cur = { ...(prev[previewItem.rowKey] || {}) };
                                      delete cur.fullDescription;
                                      const next = { ...prev };
                                      if (Object.keys(cur).length === 0) delete next[previewItem.rowKey];
                                      else next[previewItem.rowKey] = cur;
                                      return next;
                                    })
                                  }
                                  className="text-[10px] font-bold text-[#7E22CE] underline"
                                >
                                  Сбросить
                                </button>
                              )}
                            </div>
                            <textarea
                              rows={6}
                              value={
                                rowOverrides[previewItem.rowKey]?.fullDescription !== undefined
                                  ? rowOverrides[previewItem.rowKey].fullDescription
                                  : previewItem.vacancy.fullDescription.ru
                              }
                              onChange={(e) => {
                                const val = e.target.value;
                                setRowOverrides((prev) => ({
                                  ...prev,
                                  [previewItem.rowKey]: {
                                    ...prev[previewItem.rowKey],
                                    fullDescription: val,
                                  },
                                }));
                              }}
                              className="w-full resize-y rounded-xl border border-amber-900/15 bg-[#FFFDF8] p-3 text-xs leading-relaxed text-[#2E1065] focus:border-[#9333EA] focus:outline-none"
                            />
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Footer Action Bar */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-amber-900/20 bg-[#EFE1B8]/90 px-5 py-3.5">
                  <div className="text-xs font-bold text-[#3B1F60]">
                    {importing ? (
                      <span className="inline-flex items-center gap-2 text-[#6B21A8]">
                        <Loader2 className="h-4 w-4 animate-spin" />
                        <span>
                          {lang === 'pl'
                            ? `Importowanie: ${importProgress.done} z ${importProgress.total}...`
                            : lang === 'ua'
                              ? `Імпортуємо: ${importProgress.done} з ${importProgress.total}...`
                              : `Импортируем: ${importProgress.done} из ${importProgress.total}...`}
                        </span>
                      </span>
                    ) : (
                      <span>
                        {lang === 'pl'
                          ? `Zaznaczono do importu: ${selectedItems.length}`
                          : lang === 'ua'
                            ? `Обрано для імпорту: ${selectedItems.length}`
                            : `Выбрано для импорта: ${selectedItems.length}`}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      disabled={importing}
                      onClick={handleClose}
                      className="min-h-[42px] rounded-xl border border-amber-900/20 bg-[#FAF0D7] px-4 py-2 text-sm font-bold text-[#5B3E82] hover:bg-[#F3E8FF] disabled:opacity-50"
                    >
                      {lang === 'pl' ? 'Zamknij' : lang === 'ua' ? 'Закрити' : 'Закрыть'}
                    </button>
                    <button
                      type="button"
                      disabled={importing || selectedItems.length === 0}
                      onClick={() => void handleImportSelected()}
                      className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#9333EA] to-[#A855F7] px-5 py-2 text-sm font-bold text-white shadow-md shadow-purple-500/25 hover:from-[#7E22CE] hover:to-[#9333EA] disabled:opacity-50"
                    >
                      {importing ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Upload className="h-4 w-4" />
                      )}
                      <span>
                        {lang === 'pl'
                          ? `Importuj wybrane (${selectedItems.length})`
                          : lang === 'ua'
                            ? `Імпортувати обрані (${selectedItems.length})`
                            : `Импортировать выбранные (${selectedItems.length})`}
                      </span>
                    </button>
                  </div>
                </div>
              </>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
