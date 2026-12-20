import React, { useEffect, useMemo, useState } from 'react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  increment,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { onAuthStateChanged, User } from 'firebase/auth';
import {
  AlertTriangle,
  Camera,
  Check,
  Flame,
  Lock,
  LogIn,
  LogOut,
  Moon,
  Plus,
  RefreshCw,
  Shield,
  Skull,
  Swords,
  Timer,
  Trash2,
  Trophy,
  Unlock,
  User as UserIcon,
  Zap,
} from 'lucide-react';
import {
  auth,
  db,
  handleFirestoreError,
  logoutUser,
  OperationType,
  signInWithGoogle,
} from './firebase';
import {
  buildDefaultDaySchedule,
  CITIES,
  CityPreset,
  formatMinute,
  getJakartaDateKey,
  getJakartaNowMinute,
} from './lib/prayerTimes';
import { DEFAULT_DUNGEONS } from './lib/dungeons';
import { estimateMealFromPhoto, verifyTaskPhoto } from './lib/geminiVision';
import { CameraModal } from './components/CameraModal';
import { HUNTER_CLASSES, HunterAvatar, HunterClass } from './components/HunterAvatar';

interface TaskDoc {
  id: string;
  ownerId: string;
  dateKey: string;
  title: string;
  category: string;
  startMinute: number;
  endMinute: number;
  proofHint: string;
  status: 'PENDING' | 'VERIFIED' | 'MISSED';
  aiFeedback?: string;
}

interface MealDoc {
  id: string;
  ownerId: string;
  dateKey: string;
  mealType: string;
  name: string;
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  aiNotes?: string;
  createdAt: number;
}

interface LockStateDoc {
  ownerId: string;
  isLocked: boolean;
  missedReason: string;
  calorieTarget: number;
  cityName: string;
  blockedApps: string;
  updatedAt: number;
}

interface HunterProfileDoc {
  ownerId: string;
  hunterName: string;
  hunterClass: HunterClass;
  bio: string;
  bonusXp: number;
  dungeonsCleared: number;
  updatedAt: number;
}

interface DungeonDoc {
  id: string;
  ownerId: string;
  title: string;
  rank: 'E' | 'D' | 'C' | 'B' | 'A' | 'S' | 'RED';
  bossName: string;
  objective: string;
  durationMinutes: number;
  xpReward: number;
  status: 'OPEN' | 'IN_PROGRESS' | 'CLEARED' | 'FAILED';
  startedAt: number;
  createdAt: number;
}

type TabId = 'schedule' | 'dungeon' | 'sholat' | 'calories' | 'profile';

const DEFAULT_BLOCKED = ['Instagram', 'TikTok', 'Mobile Legends', 'PUBG Mobile', 'Free Fire', 'Genshin Impact'];

function getHunterRank(level: number, pct: number): { rank: string; title: string; color: string } {
  if (level >= 15 || pct >= 95) return { rank: 'S-RANK', title: 'SHADOW MONARCH', color: 'text-violet-300 border-violet-400/60 bg-violet-500/15' };
  if (level >= 10 || pct >= 80) return { rank: 'A-RANK', title: 'ELITE HUNTER', color: 'text-cyan-300 border-cyan-400/60 bg-cyan-500/15' };
  if (level >= 6 || pct >= 60) return { rank: 'B-RANK', title: 'VANGUARD', color: 'text-sky-300 border-sky-400/60 bg-sky-500/15' };
  if (level >= 4 || pct >= 40) return { rank: 'C-RANK', title: 'STRIKER', color: 'text-emerald-300 border-emerald-400/60 bg-emerald-500/15' };
  if (level >= 2 || pct >= 20) return { rank: 'D-RANK', title: 'INITIATE', color: 'text-amber-300 border-amber-400/60 bg-amber-500/15' };
  return { rank: 'E-RANK', title: 'AWAKENED', color: 'text-slate-300 border-slate-500/60 bg-slate-500/15' };
}

function rankBadgeStyle(rank: DungeonDoc['rank']) {
  if (rank === 'RED') return 'border-red-500 bg-red-600/25 text-red-300';
  if (rank === 'S' || rank === 'A') return 'border-violet-400 bg-violet-500/20 text-violet-200';
  if (rank === 'B' || rank === 'C') return 'border-cyan-400 bg-cyan-500/20 text-cyan-200';
  return 'border-emerald-400/60 bg-emerald-500/15 text-emerald-200';
}

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [tab, setTab] = useState<TabId>('schedule');
  const [tasks, setTasks] = useState<TaskDoc[]>([]);
  const [meals, setMeals] = useState<MealDoc[]>([]);
  const [lockState, setLockState] = useState<LockStateDoc | null>(null);
  const [profile, setProfile] = useState<HunterProfileDoc | null>(null);
  const [dungeons, setDungeons] = useState<DungeonDoc[]>([]);

  const [nowMs, setNowMs] = useState(Date.now());
  const [geminiKey, setGeminiKey] = useState('');
  const [calTargetInput, setCalTargetInput] = useState('2800');
  const [cityName, setCityName] = useState('Jakarta');
  const [blockedList, setBlockedList] = useState<string[]>(DEFAULT_BLOCKED);

  const [hunterNameInput, setHunterNameInput] = useState('Sung Jin-Woo');
  const [hunterClassInput, setHunterClassInput] = useState<HunterClass>('SHADOW MONARCH');
  const [hunterBioInput, setHunterBioInput] = useState('IRONMAN Finisher • 7 Languages • Founder');

  const [cameraMode, setCameraMode] = useState<
    | { type: 'NONE' }
    | { type: 'TASK'; task: TaskDoc }
    | { type: 'DUNGEON'; dungeon: DungeonDoc }
    | { type: 'RECOVERY' }
    | { type: 'MEAL' }
  >({ type: 'NONE' });

  const [busyText, setBusyText] = useState<string | null>(null);
  const [banner, setBanner] = useState<string | null>(null);
  const [authFallbackUrl, setAuthFallbackUrl] = useState<string | null>(null);

  const [showAddTask, setShowAddTask] = useState(false);
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskStart, setNewTaskStart] = useState('21');
  const [newTaskEnd, setNewTaskEnd] = useState('22');

  const [showAddDungeon, setShowAddDungeon] = useState(false);
  const [newDungeonTitle, setNewDungeonTitle] = useState('');
  const [newDungeonBoss, setNewDungeonBoss] = useState('');
  const [newDungeonObj, setNewDungeonObj] = useState('');
  const [newDungeonRank, setNewDungeonRank] = useState<DungeonDoc['rank']>('C');
  const [newDungeonMin, setNewDungeonMin] = useState('60');

  const [showAddMeal, setShowAddMeal] = useState(false);
  const [newMealName, setNewMealName] = useState('');
  const [newMealCal, setNewMealCal] = useState('600');
  const [newMealP, setNewMealP] = useState('35');
  const [newMealC, setNewMealC] = useState('65');
  const [newMealF, setNewMealF] = useState('18');

  const todayKey = useMemo(() => getJakartaDateKey(), []);
  const selectedCity: CityPreset = useMemo(
    () => CITIES.find((c) => c.name === cityName) || CITIES[0],
    [cityName]
  );

  const previewTasks: TaskDoc[] = useMemo(() => {
    if (user && tasks.length > 0) return tasks;
    return buildDefaultDaySchedule(selectedCity).map((t, idx) => ({
      id: `preview-${idx}`,
      ownerId: '',
      dateKey: todayKey,
      ...t,
      status: 'PENDING',
    }));
  }, [user, tasks, selectedCity, todayKey]);

  const previewDungeons: DungeonDoc[] = useMemo(() => {
    if (user && dungeons.length > 0) return dungeons;
    return DEFAULT_DUNGEONS.map((d, idx) => ({
      id: `preview-d-${idx}`,
      ownerId: '',
      ...d,
      status: 'OPEN',
      startedAt: 0,
      createdAt: idx + 1,
    }));
  }, [user, dungeons]);

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    if (typeof window !== 'undefined' && window.self !== window.top) {
      const u = new URL(window.location.href);
      if (u.hostname === '127.0.0.1') u.hostname = 'localhost';
      setAuthFallbackUrl(u.toString());
    }
  }, []);

  useEffect(() => {
    let unsubTasks: (() => void) | null = null;
    let unsubMeals: (() => void) | null = null;
    let unsubLock: (() => void) | null = null;
    let unsubProfile: (() => void) | null = null;
    let unsubDungeons: (() => void) | null = null;

    const unsubAuth = onAuthStateChanged(auth, async (u) => {
      unsubTasks?.();
      unsubMeals?.();
      unsubLock?.();
      unsubProfile?.();
      unsubDungeons?.();
      unsubTasks = null;
      unsubMeals = null;
      unsubLock = null;
      unsubProfile = null;
      unsubDungeons = null;

      setUser(u);
      setAuthReady(true);
      if (!u) {
        setTasks([]);
        setMeals([]);
        setLockState(null);
        setProfile(null);
        setDungeons([]);
        return;
      }

      const tasksQ = query(
        collection(db, 'tasks'),
        where('ownerId', '==', u.uid),
        where('dateKey', '==', todayKey)
      );
      let seededTasks = false;
      unsubTasks = onSnapshot(
        tasksQ,
        async (snap) => {
          const list = snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<TaskDoc, 'id'>) }))
            .sort((a, b) => a.startMinute - b.startMinute);
          setTasks(list);

          if (list.length === 0 && !seededTasks) {
            seededTasks = true;
            try {
              const batch = writeBatch(db);
              for (const item of buildDefaultDaySchedule(selectedCity)) {
                const ref = doc(collection(db, 'tasks'));
                batch.set(ref, {
                  ownerId: u.uid,
                  dateKey: todayKey,
                  title: item.title,
                  category: item.category,
                  startMinute: item.startMinute,
                  endMinute: item.endMinute,
                  proofHint: item.proofHint,
                  status: 'PENDING',
                  aiFeedback: '',
                });
              }
              await batch.commit();
            } catch (err) {
              handleFirestoreError(err, OperationType.WRITE, 'tasks');
            }
          }
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'tasks')
      );

      const mealsQ = query(
        collection(db, 'meals'),
        where('ownerId', '==', u.uid),
        where('dateKey', '==', todayKey)
      );
      unsubMeals = onSnapshot(
        mealsQ,
        (snap) => {
          const list = snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<MealDoc, 'id'>) }))
            .sort((a, b) => b.createdAt - a.createdAt);
          setMeals(list);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'meals')
      );

      const lockRef = doc(db, 'lockStates', u.uid);
      unsubLock = onSnapshot(
        lockRef,
        async (snap) => {
          if (snap.exists()) {
            const data = snap.data() as LockStateDoc;
            setLockState(data);
            setCalTargetInput(String(data.calorieTarget || 2800));
            setCityName(data.cityName || 'Jakarta');
            setBlockedList(
              data.blockedApps ? data.blockedApps.split(',').map((s) => s.trim()).filter(Boolean) : DEFAULT_BLOCKED
            );
          } else {
            const initLock: LockStateDoc = {
              ownerId: u.uid,
              isLocked: false,
              missedReason: '',
              calorieTarget: 2800,
              cityName: 'Jakarta',
              blockedApps: DEFAULT_BLOCKED.join(', '),
              updatedAt: Date.now(),
            };
            try {
              await setDoc(lockRef, initLock);
            } catch (err) {
              handleFirestoreError(err, OperationType.WRITE, `lockStates/${u.uid}`);
            }
          }
        },
        (err) => handleFirestoreError(err, OperationType.GET, `lockStates/${u.uid}`)
      );

      const profRef = doc(db, 'hunterProfiles', u.uid);
      unsubProfile = onSnapshot(
        profRef,
        async (snap) => {
          if (snap.exists()) {
            const data = snap.data() as HunterProfileDoc;
            setProfile(data);
            setHunterNameInput(data.hunterName);
            setHunterClassInput(data.hunterClass);
            setHunterBioInput(data.bio);
          } else {
            const initProf: HunterProfileDoc = {
              ownerId: u.uid,
              hunterName: u.displayName || 'Hunter',
              hunterClass: 'SHADOW MONARCH',
              bio: 'IRONMAN Finisher • 7 Languages • Founder',
              bonusXp: 0,
              dungeonsCleared: 0,
              updatedAt: Date.now(),
            };
            try {
              await setDoc(profRef, initProf);
            } catch (err) {
              handleFirestoreError(err, OperationType.WRITE, `hunterProfiles/${u.uid}`);
            }
          }
        },
        (err) => handleFirestoreError(err, OperationType.GET, `hunterProfiles/${u.uid}`)
      );

      const dungeonsQ = query(collection(db, 'dungeons'), where('ownerId', '==', u.uid));
      let seededDungeons = false;
      unsubDungeons = onSnapshot(
        dungeonsQ,
        async (snap) => {
          const list = snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<DungeonDoc, 'id'>) }))
            .sort((a, b) => a.createdAt - b.createdAt);
          setDungeons(list);

          if (list.length === 0 && !seededDungeons) {
            seededDungeons = true;
            try {
              const batch = writeBatch(db);
              const baseTs = Date.now();
              DEFAULT_DUNGEONS.forEach((d, idx) => {
                const ref = doc(collection(db, 'dungeons'));
                batch.set(ref, {
                  ownerId: u.uid,
                  title: d.title,
                  rank: d.rank,
                  bossName: d.bossName,
                  objective: d.objective,
                  durationMinutes: d.durationMinutes,
                  xpReward: d.xpReward,
                  status: 'OPEN',
                  startedAt: 0,
                  createdAt: baseTs + idx,
                });
              });
              await batch.commit();
            } catch (err) {
              handleFirestoreError(err, OperationType.WRITE, 'dungeons');
            }
          }
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'dungeons')
      );
    });

    return () => {
      unsubAuth();
      unsubTasks?.();
      unsubMeals?.();
      unsubLock?.();
      unsubProfile?.();
      unsubDungeons?.();
    };
  }, [todayKey]);

  async function requireAuth(): Promise<User | null> {
    if (auth.currentUser) return auth.currentUser;
    try {
      const u = await signInWithGoogle();
      return u;
    } catch {
      const u = new URL(window.location.href);
      if (u.hostname === '127.0.0.1') u.hostname = 'localhost';
      setAuthFallbackUrl(u.toString());
      setBanner('[ ! ] Sign in with Google required to save Quest, Profile & Dungeon data.');
      return null;
    }
  }

  async function handleCheckDeadlines() {
    const u = await requireAuth();
    if (!u) return;
    const nowMin = getJakartaNowMinute();
    const missed = tasks.filter((t) => t.status === 'PENDING' && nowMin > t.endMinute);
    if (missed.length === 0) {
      setBanner('[ SYSTEM ] All active quests are within deadline.');
      return;
    }
    try {
      const batch = writeBatch(db);
      for (const m of missed) {
        batch.update(doc(db, 'tasks', m.id), { status: 'MISSED' });
      }
      batch.set(
        doc(db, 'lockStates', u.uid),
        {
          ownerId: u.uid,
          isLocked: true,
          missedReason: `FAILED QUEST: ${missed[missed.length - 1].title}`,
          calorieTarget: Number(calTargetInput) || 2800,
          cityName,
          blockedApps: blockedList.join(', '),
          updatedAt: Date.now(),
        },
        { merge: true }
      );
      await batch.commit();
      setBanner(`[ ! ] PENALTY QUEST TRIGGERED: Missed ${missed[missed.length - 1].title}`);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'tasks');
    }
  }

  async function handleEnterDungeon(d: DungeonDoc) {
    const u = await requireAuth();
    if (!u) return;
    try {
      await updateDoc(doc(db, 'dungeons', d.id), {
        status: 'IN_PROGRESS',
        startedAt: Date.now(),
      });
      setBanner(`[ GATE ENTERED ] ${d.title} — Defeat ${d.bossName} in ${d.durationMinutes}m!`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `dungeons/${d.id}`);
    }
  }

  async function handleResetDungeon(d: DungeonDoc) {
    const u = await requireAuth();
    if (!u) return;
    try {
      await updateDoc(doc(db, 'dungeons', d.id), {
        status: 'OPEN',
        startedAt: 0,
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `dungeons/${d.id}`);
    }
  }

  async function handleCameraCapture(base64Jpeg: string) {
    const mode = cameraMode;
    setCameraMode({ type: 'NONE' });
    const u = await requireAuth();
    if (!u) return;

    setBusyText('[ SYSTEM ] ANALYZING VISUAL PROOF...');
    try {
      if (mode.type === 'TASK') {
        const res = await verifyTaskPhoto(geminiKey, mode.task.title, mode.task.proofHint, base64Jpeg);
        if (res.verified) {
          await updateDoc(doc(db, 'tasks', mode.task.id), {
            status: 'VERIFIED',
            aiFeedback: res.reason,
          });
          const remainingMissed = tasks.some((t) => t.id !== mode.task.id && t.status === 'MISSED');
          if (!remainingMissed && lockState?.isLocked) {
            await updateDoc(doc(db, 'lockStates', u.uid), {
              isLocked: false,
              missedReason: '',
              updatedAt: Date.now(),
            });
          }
          setBanner(`[ QUEST CLEARED ] +100 XP • ${res.reason}`);
        } else {
          setBanner(`[ VERIFICATION FAILED ] ${res.reason}`);
        }
      } else if (mode.type === 'DUNGEON') {
        const d = mode.dungeon;
        const res = await verifyTaskPhoto(geminiKey, `${d.title}: ${d.bossName}`, d.objective, base64Jpeg);
        if (res.verified) {
          await updateDoc(doc(db, 'dungeons', d.id), {
            status: 'CLEARED',
          });
          await updateDoc(doc(db, 'hunterProfiles', u.uid), {
            bonusXp: increment(d.xpReward),
            dungeonsCleared: increment(1),
            updatedAt: Date.now(),
          });
          setBanner(`[ DUNGEON CLEARED ] +${d.xpReward} XP! Boss ${d.bossName} defeated.`);
        } else {
          setBanner(`[ BOSS NOT DEFEATED ] ${res.reason}`);
        }
      } else if (mode.type === 'RECOVERY') {
        const res = await verifyTaskPhoto(
          geminiKey,
          'Punishment Recovery (20 Push-ups / Study / Missed Task)',
          'Clear live photo of workout, study desk, or completed missed task',
          base64Jpeg
        );
        if (res.verified) {
          await updateDoc(doc(db, 'lockStates', u.uid), {
            isLocked: false,
            missedReason: '',
            updatedAt: Date.now(),
          });
          setBanner(`[ PENALTY CLEARED ] Seal lifted! ${res.reason}`);
        } else {
          setBanner(`[ RECOVERY REJECTED ] ${res.reason}`);
        }
      } else if (mode.type === 'MEAL') {
        const est = await estimateMealFromPhoto(geminiKey, base64Jpeg);
        await addDoc(collection(db, 'meals'), {
          ownerId: u.uid,
          dateKey: todayKey,
          mealType: 'Meal',
          name: est.mealName,
          calories: est.calories,
          proteinG: est.proteinG,
          carbsG: est.carbsG,
          fatG: est.fatG,
          aiNotes: est.notes,
          createdAt: Date.now(),
        });
        setBanner(`[ STAMINA RESTORED ] +40 XP • ${est.mealName} (~${est.calories} kcal)`);
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'tasks');
    } finally {
      setBusyText(null);
    }
  }

  async function handleAddTask(e: React.FormEvent) {
    e.preventDefault();
    const u = await requireAuth();
    if (!u || !newTaskTitle.trim()) return;
    const s = Math.max(0, Math.min(23, Number(newTaskStart) || 21)) * 60;
    const end = Math.max(s + 15, Math.min(23, Number(newTaskEnd) || 22) * 60);
    try {
      await addDoc(collection(db, 'tasks'), {
        ownerId: u.uid,
        dateKey: todayKey,
        title: newTaskTitle.trim(),
        category: 'OTHER',
        startMinute: s,
        endMinute: end,
        proofHint: `Live photo proof of ${newTaskTitle.trim()}`,
        status: 'PENDING',
        aiFeedback: '',
      });
      setNewTaskTitle('');
      setShowAddTask(false);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'tasks');
    }
  }

  async function handleAddDungeon(e: React.FormEvent) {
    e.preventDefault();
    const u = await requireAuth();
    if (!u || !newDungeonTitle.trim()) return;
    const dur = Math.max(5, Math.min(1440, Number(newDungeonMin) || 60));
    const rewardMap: Record<DungeonDoc['rank'], number> = {
      E: 150,
      D: 250,
      C: 400,
      B: 600,
      A: 900,
      S: 1200,
      RED: 1500,
    };
    try {
      await addDoc(collection(db, 'dungeons'), {
        ownerId: u.uid,
        title: newDungeonTitle.trim(),
        rank: newDungeonRank,
        bossName: newDungeonBoss.trim() || 'Gate Boss',
        objective: newDungeonObj.trim() || `Complete ${newDungeonTitle.trim()} within ${dur}m`,
        durationMinutes: dur,
        xpReward: rewardMap[newDungeonRank],
        status: 'OPEN',
        startedAt: 0,
        createdAt: Date.now(),
      });
      setNewDungeonTitle('');
      setNewDungeonBoss('');
      setNewDungeonObj('');
      setShowAddDungeon(false);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'dungeons');
    }
  }

  async function handleAddManualMeal(e: React.FormEvent) {
    e.preventDefault();
    const u = await requireAuth();
    if (!u || !newMealName.trim()) return;
    try {
      await addDoc(collection(db, 'meals'), {
        ownerId: u.uid,
        dateKey: todayKey,
        mealType: 'Meal',
        name: newMealName.trim(),
        calories: Number(newMealCal) || 500,
        proteinG: Number(newMealP) || 25,
        carbsG: Number(newMealC) || 50,
        fatG: Number(newMealF) || 15,
        aiNotes: 'Manual entry',
        createdAt: Date.now(),
      });
      setNewMealName('');
      setShowAddMeal(false);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'meals');
    }
  }

  async function handleDeleteMeal(id: string) {
    const u = await requireAuth();
    if (!u) return;
    try {
      await deleteDoc(doc(db, 'meals', id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `meals/${id}`);
    }
  }

  async function handleToggleLockTest(lock: boolean) {
    const u = await requireAuth();
    if (!u) return;
    try {
      await setDoc(
        doc(db, 'lockStates', u.uid),
        {
          ownerId: u.uid,
          isLocked: lock,
          missedReason: lock ? 'PENALTY QUEST ACTIVE — Submit recovery proof to break seal' : '',
          calorieTarget: Number(calTargetInput) || 2800,
          cityName,
          blockedApps: blockedList.join(', '),
          updatedAt: Date.now(),
        },
        { merge: true }
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `lockStates/${u.uid}`);
    }
  }

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    const u = await requireAuth();
    if (!u) return;
    try {
      await setDoc(
        doc(db, 'hunterProfiles', u.uid),
        {
          ownerId: u.uid,
          hunterName: hunterNameInput.trim() || 'Hunter',
          hunterClass: hunterClassInput,
          bio: hunterBioInput.trim(),
          bonusXp: profile?.bonusXp ?? 0,
          dungeonsCleared: profile?.dungeonsCleared ?? 0,
          updatedAt: Date.now(),
        },
        { merge: true }
      );
      setBanner('[ SYSTEM ] Hunter Profile updated.');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `hunterProfiles/${u.uid}`);
    }
  }

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    const u = await requireAuth();
    if (!u) return;
    try {
      await setDoc(
        doc(db, 'lockStates', u.uid),
        {
          ownerId: u.uid,
          isLocked: lockState?.isLocked ?? false,
          missedReason: lockState?.missedReason ?? '',
          calorieTarget: Number(calTargetInput) || 2800,
          cityName,
          blockedApps: blockedList.join(', '),
          updatedAt: Date.now(),
        },
        { merge: true }
      );
      setBanner('[ SYSTEM ] Hunter parameters updated.');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `lockStates/${u.uid}`);
    }
  }

  const totalCal = meals.reduce((s, m) => s + m.calories, 0);
  const targetCal = lockState?.calorieTarget || Number(calTargetInput) || 2800;
  const calPct = Math.min(100, Math.round((totalCal / Math.max(1, targetCal)) * 100));

  const verifiedCount = previewTasks.filter((t) => t.status === 'VERIFIED').length;
  const questPct = previewTasks.length ? Math.round((verifiedCount / previewTasks.length) * 100) : 0;
  const totalXp = verifiedCount * 100 + meals.length * 40 + (profile?.bonusXp ?? 0);
  const level = 1 + Math.floor(totalXp / 300);
  const levelPct = Math.round(((totalXp % 300) / 300) * 100);
  const hunterRank = getHunterRank(level, questPct);
  const isLocked = lockState?.isLocked ?? false;

  const statStr = 10 + previewTasks.filter((t) => t.title.includes('Gym') && t.status === 'VERIFIED').length * 12 + (profile?.dungeonsCleared ?? 0) * 3;
  const statAgi = 10 + previewTasks.filter((t) => t.category === 'IRONMAN' && t.status === 'VERIFIED').length * 10;
  const statInt = 10 + previewTasks.filter((t) => ['LANGUAGE', 'TRADING', 'STARTUP'].includes(t.category) && t.status === 'VERIFIED').length * 12;
  const statVit = 10 + Math.round(calPct / 10);
  const statSpirit = 10 + previewTasks.filter((t) => t.category === 'SHOLAT' && t.status === 'VERIFIED').length * 15;

  return (
    <div className="min-h-screen pb-24 text-cyan-50">
      {cameraMode.type !== 'NONE' && (
        <CameraModal
          title={
            cameraMode.type === 'TASK'
              ? `[ QUEST PROOF ] ${cameraMode.task.title}`
              : cameraMode.type === 'DUNGEON'
              ? `[ BOSS CLEAR ] ${cameraMode.dungeon.title}`
              : cameraMode.type === 'RECOVERY'
              ? '[ PENALTY RECOVERY PROOF ]'
              : '[ SCAN RATION / MEAL ]'
          }
          subtitle={
            cameraMode.type === 'TASK'
              ? cameraMode.task.proofHint
              : cameraMode.type === 'DUNGEON'
              ? cameraMode.dungeon.objective
              : cameraMode.type === 'RECOVERY'
              ? 'Capture live proof of completed missed quest or 20 push-ups'
              : 'Capture live meal photo to calculate HP/Calorie intake'
          }
          onCapture={handleCameraCapture}
          onClose={() => setCameraMode({ type: 'NONE' })}
        />
      )}

      {/* System Top Bar */}
      <header
        className={`sticky top-0 z-20 border-b backdrop-blur-md px-4 py-3 ${
          isLocked ? 'border-red-500/50 bg-[#140408]/90' : 'border-cyan-400/30 bg-[#030712]/90'
        }`}
      >
        <div className="mx-auto flex max-w-3xl items-center justify-between">
          <div>
            <div className="flex items-center gap-2">
              <span
                className={`text-xs font-mono font-bold tracking-widest ${
                  isLocked ? 'text-red-400 system-danger-text' : 'text-cyan-400 system-glow-text'
                }`}
              >
                [ SYSTEM ]
              </span>
              <h1 className="text-xl font-bold tracking-wider uppercase text-white">IRONLOCK</h1>
              <span className={`rounded border px-2 py-0.5 text-[11px] font-bold tracking-wider ${hunterRank.color}`}>
                {hunterRank.rank}
              </span>
            </div>
            <p className="font-mono text-[11px] text-cyan-200/70">
              {todayKey} WIB • LV.{level} ({totalXp} XP) • {profile?.dungeonsCleared ?? 0} GATES
            </p>
          </div>

          <div className="flex items-center gap-2">
            {isLocked && (
              <button
                onClick={() => setTab('profile')}
                className="rounded border border-red-400 bg-red-600/30 px-2.5 py-1 font-mono text-[11px] font-bold text-red-200 animate-pulse"
              >
                [PENALTY]
              </button>
            )}
            {authReady &&
              (user ? (
                <button
                  onClick={() => logoutUser()}
                  className="flex items-center gap-1.5 rounded border border-cyan-400/40 bg-cyan-950/40 px-3 py-1.5 text-xs font-semibold tracking-wider text-cyan-200 hover:bg-cyan-900/50"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  {user.displayName?.split(' ')[0]?.toUpperCase() || 'EXIT'}
                </button>
              ) : (
                <button
                  onClick={() => requireAuth()}
                  className="flex items-center gap-1.5 rounded border border-cyan-300 bg-cyan-400/90 px-3 py-1.5 text-xs font-bold tracking-wider text-slate-950 shadow-[0_0_15px_rgba(34,211,238,0.45)] hover:bg-cyan-300"
                >
                  <LogIn className="h-3.5 w-3.5" />
                  SIGN IN WITH GOOGLE
                </button>
              ))}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-3xl space-y-4 p-4">
        {authFallbackUrl && !user && (
          <div className="system-panel rounded-lg p-3 text-xs text-amber-200 flex items-center justify-between gap-2 border-amber-400/50">
            <span>[ ! ] Embedded preview may block popup login.</span>
            <a
              href={authFallbackUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="shrink-0 rounded bg-amber-400 px-2.5 py-1 font-bold text-slate-950"
            >
              OPEN IN BROWSER
            </a>
          </div>
        )}

        {banner && (
          <div className="system-panel flex items-center justify-between rounded-lg px-4 py-2.5 text-sm font-medium text-cyan-100">
            <span className="font-mono text-xs">{banner}</span>
            <button onClick={() => setBanner(null)} className="text-xs text-cyan-400 hover:text-white">
              [CLOSE]
            </button>
          </div>
        )}

        {/* Hunter Mini Status Window */}
        <section className={`${isLocked ? 'system-panel-danger' : 'system-panel'} rounded-xl p-4`}>
          <div className="flex items-center gap-3">
            <HunterAvatar hunterClass={profile?.hunterClass || hunterClassInput} size={62} />
            <div className="min-w-0 flex-1">
              <p className="font-mono text-[10px] tracking-widest text-cyan-400">
                {profile?.hunterClass || hunterClassInput} • {hunterRank.title}
              </p>
              <h2 className="truncate text-lg font-bold tracking-wide text-white uppercase">
                {profile?.hunterName || user?.displayName || 'HUNTER'}
              </h2>
              <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-900 border border-cyan-500/30">
                <div
                  className="h-full bg-gradient-to-r from-cyan-500 to-sky-300 shadow-[0_0_10px_rgba(34,211,238,0.8)] transition-all"
                  style={{ width: `${levelPct}%` }}
                />
              </div>
            </div>
            <div className="text-right font-mono shrink-0">
              <p className="text-[10px] text-cyan-300">LV.{level}</p>
              <p className="text-sm font-bold text-white">
                {verifiedCount}/{previewTasks.length}
              </p>
            </div>
          </div>
        </section>

        {/* Penalty Quest Alert */}
        {isLocked && (
          <div className="system-panel-danger rounded-xl p-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="flex items-center gap-2 text-base font-extrabold tracking-wider text-red-400 system-danger-text uppercase">
                  <Skull className="h-5 w-5" />
                  PENALTY QUEST: SEAL ACTIVE
                </h2>
                <p className="mt-1 text-sm text-red-100">
                  {lockState?.missedReason || 'Failed to complete scheduled quest within deadline.'}
                </p>
                <p className="mt-1 font-mono text-xs text-red-300">
                  SEALED: {blockedList.join(' • ')}
                </p>
              </div>
              <button
                onClick={async () => {
                  if (await requireAuth()) setCameraMode({ type: 'RECOVERY' });
                }}
                className="shrink-0 flex items-center justify-center gap-1.5 rounded-lg border border-red-300 bg-red-600 px-4 py-2.5 text-xs font-bold tracking-wider text-white shadow-[0_0_18px_rgba(239,68,68,0.6)] hover:bg-red-500"
              >
                <Camera className="h-4 w-4" />
                SUBMIT RECOVERY PROOF
              </button>
            </div>
          </div>
        )}

        {/* TAB 1: DAILY QUESTS */}
        {tab === 'schedule' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-mono text-sm font-bold tracking-widest text-cyan-300 uppercase">
                [ DAILY QUESTS: {verifiedCount}/{previewTasks.length} ]
              </h2>
              <div className="flex gap-2">
                <button
                  onClick={handleCheckDeadlines}
                  className="flex items-center gap-1 rounded border border-cyan-500/40 bg-slate-900/80 px-3 py-1.5 text-xs font-semibold tracking-wider text-cyan-200 hover:bg-cyan-950/60"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  SCAN
                </button>
                <button
                  onClick={() => setShowAddTask(true)}
                  className="flex items-center gap-1 rounded border border-cyan-400/50 bg-cyan-500/20 px-3 py-1.5 text-xs font-bold tracking-wider text-cyan-200 hover:bg-cyan-500/30"
                >
                  <Plus className="h-3.5 w-3.5" />
                  ADD QUEST
                </button>
              </div>
            </div>

            {previewTasks.map((t) => {
              const isDone = t.status === 'VERIFIED';
              const isMissed = t.status === 'MISSED';
              return (
                <div
                  key={t.id}
                  className={`${
                    isMissed ? 'system-panel-danger' : 'system-panel'
                  } flex items-center justify-between gap-3 rounded-xl p-3.5 transition`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 font-mono text-[11px]">
                      <span className="text-cyan-400">
                        {formatMinute(t.startMinute)}–{formatMinute(t.endMinute)}
                      </span>
                      <span className="rounded border border-cyan-500/30 bg-cyan-950/60 px-1.5 py-0.5 text-[10px] text-cyan-200">
                        {t.category}
                      </span>
                      {isMissed && <span className="text-red-400 font-bold tracking-wider">[FAILED]</span>}
                      {isDone && <span className="text-emerald-400 font-bold tracking-wider">[CLEARED]</span>}
                    </div>
                    <p className="mt-0.5 text-base font-bold tracking-wide text-white truncate">{t.title}</p>
                    {t.aiFeedback && <p className="mt-0.5 text-xs text-emerald-300/90">{t.aiFeedback}</p>}
                  </div>

                  {isDone ? (
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-emerald-400/50 bg-emerald-500/20 text-emerald-300">
                      <Check className="h-5 w-5" />
                    </div>
                  ) : (
                    <button
                      onClick={async () => {
                        if (await requireAuth()) setCameraMode({ type: 'TASK', task: t });
                      }}
                      className="shrink-0 flex items-center gap-1.5 rounded-lg border border-cyan-300/70 bg-cyan-500/20 px-3 py-2 text-xs font-bold tracking-wider text-cyan-200 hover:bg-cyan-400 hover:text-slate-950"
                    >
                      <Camera className="h-3.5 w-3.5" />
                      PROOF
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* TAB 2: DUNGEON GATES */}
        {tab === 'dungeon' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <p className="font-mono text-xs tracking-widest text-cyan-400">[ DUNGEON GATES ]</p>
                <h2 className="text-lg font-bold text-white uppercase">
                  Timed Boss Challenges • {profile?.dungeonsCleared ?? 0} Cleared
                </h2>
              </div>
              <button
                onClick={() => setShowAddDungeon(true)}
                className="flex items-center gap-1 rounded border border-cyan-400/50 bg-cyan-500/20 px-3 py-1.5 text-xs font-bold tracking-wider text-cyan-200 hover:bg-cyan-500/30"
              >
                <Plus className="h-3.5 w-3.5" />
                NEW GATE
              </button>
            </div>

            {previewDungeons.map((d) => {
              const isRed = d.rank === 'RED';
              const elapsedSec = d.startedAt > 0 ? Math.floor((nowMs - d.startedAt) / 1000) : 0;
              const remainSec = Math.max(0, d.durationMinutes * 60 - elapsedSec);
              const mm = String(Math.floor(remainSec / 60)).padStart(2, '0');
              const ss = String(remainSec % 60).padStart(2, '0');

              return (
                <div
                  key={d.id}
                  className={`${isRed ? 'system-panel-danger' : 'system-panel'} rounded-xl p-4 space-y-2`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className={`rounded border px-2 py-0.5 font-mono text-[11px] font-bold ${rankBadgeStyle(d.rank)}`}>
                        {d.rank === 'RED' ? 'RED GATE' : `${d.rank}-RANK`}
                      </span>
                      <h3 className="text-base font-bold text-white">{d.title}</h3>
                    </div>
                    <span className="font-mono text-xs font-bold text-amber-300">+{d.xpReward} XP</span>
                  </div>

                  <p className="font-mono text-xs text-cyan-300/90">
                    BOSS: {d.bossName} • TIME LIMIT: {d.durationMinutes}m
                  </p>
                  <p className="text-sm text-cyan-100/80">{d.objective}</p>

                  <div className="flex items-center justify-between pt-1">
                    {d.status === 'IN_PROGRESS' ? (
                      <>
                        <span className="flex items-center gap-1.5 font-mono text-sm font-bold text-amber-300">
                          <Timer className="h-4 w-4 animate-pulse" />
                          {mm}:{ss} LEFT
                        </span>
                        <div className="flex gap-2">
                          <button
                            onClick={() => handleResetDungeon(d)}
                            className="rounded border border-slate-600 px-2.5 py-1.5 text-xs text-slate-300"
                          >
                            RETREAT
                          </button>
                          <button
                            onClick={async () => {
                              if (await requireAuth()) setCameraMode({ type: 'DUNGEON', dungeon: d });
                            }}
                            className="flex items-center gap-1.5 rounded-lg bg-emerald-400 px-3 py-1.5 text-xs font-bold text-slate-950"
                          >
                            <Camera className="h-3.5 w-3.5" />
                            CLEAR BOSS
                          </button>
                        </div>
                      </>
                    ) : d.status === 'CLEARED' ? (
                      <div className="flex w-full items-center justify-between">
                        <span className="flex items-center gap-1.5 font-mono text-xs font-bold text-emerald-400">
                          <Trophy className="h-4 w-4" />
                          [ BOSS DEFEATED ]
                        </span>
                        <button
                          onClick={() => handleResetDungeon(d)}
                          className="font-mono text-xs text-cyan-300 hover:underline"
                        >
                          [ RE-ENTER ]
                        </button>
                      </div>
                    ) : (
                      <button
                        onClick={() => handleEnterDungeon(d)}
                        className={`rounded-lg px-4 py-2 text-xs font-bold tracking-wider ${
                          isRed
                            ? 'bg-red-600 text-white hover:bg-red-500'
                            : 'bg-cyan-400 text-slate-950 hover:bg-cyan-300'
                        }`}
                      >
                        ENTER GATE
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* TAB 3: SPIRIT (SHOLAT) */}
        {tab === 'sholat' && (
          <div className="space-y-3">
            <div className="system-panel rounded-xl p-4">
              <p className="font-mono text-xs tracking-widest text-cyan-400">[ SPIRITUAL GATES ]</p>
              <h2 className="text-lg font-bold text-white uppercase">Jadwal Sholat — {cityName}</h2>
              <p className="mt-1 text-xs text-cyan-100/70">
                Complete each prayer gate within its window using live camera proof to avoid Penalty Mode.
              </p>
            </div>
            {previewTasks
              .filter((t) => t.category === 'SHOLAT')
              .map((p) => (
                <div key={p.id} className="system-panel flex items-center justify-between rounded-xl p-4">
                  <div>
                    <p className="text-base font-bold tracking-wide text-white">{p.title}</p>
                    <p className="font-mono text-xs text-cyan-300/80">
                      GATE {formatMinute(p.startMinute)} • DEADLINE {formatMinute(p.endMinute)}
                    </p>
                  </div>
                  {p.status === 'VERIFIED' ? (
                    <span className="rounded border border-emerald-400/50 bg-emerald-500/20 px-3 py-1.5 font-mono text-xs font-bold text-emerald-300">
                      [CLEARED]
                    </span>
                  ) : (
                    <button
                      onClick={async () => {
                        if (await requireAuth()) setCameraMode({ type: 'TASK', task: p });
                      }}
                      className="flex items-center gap-1.5 rounded-lg border border-cyan-300/70 bg-cyan-500/20 px-3 py-2 text-xs font-bold tracking-wider text-cyan-200 hover:bg-cyan-400 hover:text-slate-950"
                    >
                      <Camera className="h-3.5 w-3.5" />
                      VERIFY
                    </button>
                  )}
                </div>
              ))}
          </div>
        )}

        {/* TAB 4: STAMINA / CALORIES */}
        {tab === 'calories' && (
          <div className="space-y-4">
            <div className="system-panel rounded-xl p-4">
              <div className="flex items-baseline justify-between">
                <span className="font-mono text-xs tracking-widest text-cyan-400">[ STAMINA &amp; RATION LOG ]</span>
                <span className="font-mono text-lg font-extrabold text-cyan-300">
                  {totalCal} / {targetCal} KCAL
                </span>
              </div>
              <div className="mt-2 h-3 w-full overflow-hidden rounded-full border border-cyan-500/30 bg-slate-900">
                <div
                  className="h-full bg-gradient-to-r from-emerald-500 to-cyan-400 shadow-[0_0_12px_rgba(34,211,238,0.7)] transition-all"
                  style={{ width: `${calPct}%` }}
                />
              </div>
              <p className="mt-2 font-mono text-xs text-cyan-200/80">
                PRO: {meals.reduce((s, m) => s + m.proteinG, 0)}g • CARB: {meals.reduce((s, m) => s + m.carbsG, 0)}g • FAT: {meals.reduce((s, m) => s + m.fatG, 0)}g
              </p>
              <div className="mt-3 flex gap-2">
                <button
                  onClick={async () => {
                    if (await requireAuth()) setCameraMode({ type: 'MEAL' });
                  }}
                  className="flex flex-1 items-center justify-center gap-2 rounded-lg border border-cyan-300 bg-cyan-400 py-2.5 text-sm font-bold tracking-wider text-slate-950 hover:bg-cyan-300"
                >
                  <Camera className="h-4 w-4" />
                  SCAN MEAL (AI)
                </button>
                <button
                  onClick={() => setShowAddMeal(true)}
                  className="rounded-lg border border-cyan-500/40 bg-slate-900 px-4 py-2.5 text-sm font-bold tracking-wider text-cyan-200 hover:bg-slate-800"
                >
                  + MANUAL
                </button>
              </div>
            </div>

            {meals.map((m) => (
              <div key={m.id} className="system-panel flex items-center justify-between rounded-xl p-3.5">
                <div>
                  <p className="font-bold text-white">{m.name}</p>
                  <p className="font-mono text-xs text-cyan-300/80">
                    {m.calories} kcal (P {m.proteinG}g / C {m.carbsG}g / F {m.fatG}g)
                  </p>
                  {m.aiNotes && <p className="text-xs text-cyan-200/70">{m.aiNotes}</p>}
                </div>
                <button
                  onClick={() => handleDeleteMeal(m.id)}
                  className="p-2 text-slate-400 hover:text-red-400"
                  aria-label="Delete meal"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        )}

        {/* TAB 5: CHARACTER PROFILE, STATS & PENALTY CONFIG */}
        {tab === 'profile' && (
          <div className="space-y-4">
            {/* Character Profile Card */}
            <form onSubmit={handleSaveProfile} className="system-panel rounded-xl p-4 space-y-4">
              <div className="flex items-center gap-4">
                <HunterAvatar hunterClass={hunterClassInput} size={82} />
                <div className="min-w-0 flex-1">
                  <p className="font-mono text-xs tracking-widest text-violet-300">[ HUNTER PROFILE ]</p>
                  <h2 className="text-xl font-extrabold text-white uppercase truncate">
                    {hunterNameInput || 'HUNTER'}
                  </h2>
                  <p className="font-mono text-xs text-cyan-300">
                    {hunterRank.rank} • LV.{level} • {profile?.dungeonsCleared ?? 0} DUNGEONS CLEARED
                  </p>
                </div>
              </div>

              {/* 5-Stat Sheet */}
              <div className="grid grid-cols-5 gap-2 font-mono text-center">
                {[
                  { label: 'STR', val: statStr },
                  { label: 'AGI', val: statAgi },
                  { label: 'INT', val: statInt },
                  { label: 'VIT', val: statVit },
                  { label: 'SPR', val: statSpirit },
                ].map((s) => (
                  <div key={s.label} className="rounded-lg border border-cyan-500/30 bg-slate-950/80 py-2">
                    <p className="text-[10px] text-cyan-400">{s.label}</p>
                    <p className="text-base font-bold text-white">{s.val}</p>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-mono text-xs text-cyan-300/80 mb-1">HUNTER NAME</label>
                  <input
                    type="text"
                    value={hunterNameInput}
                    onChange={(e) => setHunterNameInput(e.target.value)}
                    className="w-full rounded-lg border border-cyan-500/30 bg-slate-950 px-3 py-2 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block font-mono text-xs text-cyan-300/80 mb-1">CLASS</label>
                  <select
                    value={hunterClassInput}
                    onChange={(e) => setHunterClassInput(e.target.value as HunterClass)}
                    className="w-full rounded-lg border border-cyan-500/30 bg-slate-950 px-3 py-2 text-sm text-white"
                  >
                    {HUNTER_CLASSES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-mono text-xs text-cyan-300/80 mb-1">HUNTER GOAL / BIO</label>
                <input
                  type="text"
                  value={hunterBioInput}
                  onChange={(e) => setHunterBioInput(e.target.value)}
                  className="w-full rounded-lg border border-cyan-500/30 bg-slate-950 px-3 py-2 text-sm text-white"
                />
              </div>

              <button
                type="submit"
                className="rounded-lg bg-violet-500 px-4 py-2 text-sm font-bold tracking-wider text-white hover:bg-violet-400"
              >
                SAVE CHARACTER PROFILE
              </button>
            </form>

            {/* Penalty Control */}
            <div className={`${isLocked ? 'system-panel-danger' : 'system-panel'} rounded-xl p-4 space-y-2`}>
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-mono text-xs tracking-widest text-cyan-400">[ PENALTY SYSTEM ]</p>
                  <h3 className="font-bold text-white uppercase">
                    {isLocked ? 'SEALED — DISTRACTIONS LOCKED' : 'NO ACTIVE PENALTY'}
                  </h3>
                </div>
                {isLocked ? (
                  <button
                    onClick={async () => {
                      if (await requireAuth()) setCameraMode({ type: 'RECOVERY' });
                    }}
                    className="flex items-center gap-1.5 rounded-lg bg-red-600 px-3 py-2 text-xs font-bold text-white"
                  >
                    <Unlock className="h-3.5 w-3.5" />
                    BREAK SEAL
                  </button>
                ) : (
                  <button
                    onClick={() => handleToggleLockTest(true)}
                    className="flex items-center gap-1.5 rounded-lg border border-red-500/60 px-3 py-2 text-xs font-bold text-red-400 hover:bg-red-950/50"
                  >
                    <AlertTriangle className="h-3.5 w-3.5" />
                    SIMULATE PENALTY
                  </button>
                )}
              </div>
            </div>

            {/* System Parameters */}
            <form onSubmit={handleSaveSettings} className="system-panel rounded-xl p-4 space-y-3">
              <h3 className="font-mono text-sm font-bold tracking-widest text-cyan-300 uppercase">
                [ SYSTEM PARAMETERS ]
              </h3>
              <div>
                <label className="block font-mono text-xs text-cyan-300/80 mb-1">
                  GEMINI API KEY (OPTIONAL — SESSION ONLY)
                </label>
                <input
                  type="password"
                  value={geminiKey}
                  onChange={(e) => setGeminiKey(e.target.value)}
                  placeholder="AIza..."
                  className="w-full rounded-lg border border-cyan-500/30 bg-slate-950 px-3 py-2 text-sm text-white"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-mono text-xs text-cyan-300/80 mb-1">DAILY KCAL TARGET</label>
                  <input
                    type="number"
                    value={calTargetInput}
                    onChange={(e) => setCalTargetInput(e.target.value)}
                    className="w-full rounded-lg border border-cyan-500/30 bg-slate-950 px-3 py-2 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block font-mono text-xs text-cyan-300/80 mb-1">PRAYER CITY</label>
                  <select
                    value={cityName}
                    onChange={(e) => setCityName(e.target.value)}
                    className="w-full rounded-lg border border-cyan-500/30 bg-slate-950 px-3 py-2 text-sm text-white"
                  >
                    {CITIES.map((c) => (
                      <option key={c.name} value={c.name}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-mono text-xs text-cyan-300/80 mb-1">SEALED APPS DURING PENALTY</label>
                <input
                  type="text"
                  value={blockedList.join(', ')}
                  onChange={(e) =>
                    setBlockedList(e.target.value.split(',').map((s) => s.trim()).filter(Boolean))
                  }
                  className="w-full rounded-lg border border-cyan-500/30 bg-slate-950 px-3 py-2 text-sm text-white"
                />
              </div>
              <button
                type="submit"
                className="rounded-lg bg-cyan-400 px-4 py-2 text-sm font-bold tracking-wider text-slate-950 hover:bg-cyan-300"
              >
                SAVE PARAMETERS
              </button>
            </form>
          </div>
        )}
      </main>

      {/* Bottom 5-Tab System HUD */}
      <nav className="fixed bottom-0 inset-x-0 z-20 border-t border-cyan-400/30 bg-[#030712]/95 backdrop-blur-md">
        <div className="mx-auto grid max-w-3xl grid-cols-5">
          {[
            { id: 'schedule' as const, label: 'QUESTS', icon: Swords },
            { id: 'dungeon' as const, label: 'DUNGEON', icon: Shield },
            { id: 'sholat' as const, label: 'SPIRIT', icon: Moon },
            { id: 'calories' as const, label: 'STAMINA', icon: Flame },
            { id: 'profile' as const, label: isLocked ? 'PENALTY' : 'PROFILE', icon: isLocked ? Lock : UserIcon },
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setTab(item.id)}
                className={`flex flex-col items-center py-2.5 font-mono text-[10px] font-bold tracking-wider ${
                  active
                    ? item.id === 'profile' && isLocked
                      ? 'text-red-400 system-danger-text'
                      : 'text-cyan-300 system-glow-text'
                    : 'text-slate-400 hover:text-cyan-200'
                }`}
              >
                <Icon className="h-5 w-5 mb-0.5" />
                {item.label}
              </button>
            );
          })}
        </div>
      </nav>

      {/* Add Quest Modal */}
      {showAddTask && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/80 p-4">
          <form onSubmit={handleAddTask} className="system-panel w-full max-w-md rounded-2xl p-5 space-y-3">
            <h3 className="font-mono text-base font-bold tracking-wider text-cyan-300">[ + NEW QUEST ]</h3>
            <input
              type="text"
              required
              placeholder="Quest title"
              value={newTaskTitle}
              onChange={(e) => setNewTaskTitle(e.target.value)}
              className="w-full rounded-lg border border-cyan-500/30 bg-slate-950 px-3 py-2 text-sm text-white"
            />
            <div className="grid grid-cols-2 gap-3">
              <input
                type="number"
                min={0}
                max={23}
                value={newTaskStart}
                onChange={(e) => setNewTaskStart(e.target.value)}
                placeholder="Start hour"
                className="rounded-lg border border-cyan-500/30 bg-slate-950 px-3 py-2 text-sm text-white"
              />
              <input
                type="number"
                min={0}
                max={23}
                value={newTaskEnd}
                onChange={(e) => setNewTaskEnd(e.target.value)}
                placeholder="End hour"
                className="rounded-lg border border-cyan-500/30 bg-slate-950 px-3 py-2 text-sm text-white"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setShowAddTask(false)} className="rounded-lg px-4 py-2 text-sm text-slate-300">
                Cancel
              </button>
              <button type="submit" className="rounded-lg bg-cyan-400 px-4 py-2 text-sm font-bold text-slate-950">
                ACCEPT QUEST
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Add Dungeon Modal */}
      {showAddDungeon && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/80 p-4">
          <form onSubmit={handleAddDungeon} className="system-panel w-full max-w-md rounded-2xl p-5 space-y-3">
            <h3 className="font-mono text-base font-bold tracking-wider text-cyan-300">[ + SPAWN DUNGEON GATE ]</h3>
            <input
              type="text"
              required
              placeholder="Gate Name (e.g. Midnight Marathon)"
              value={newDungeonTitle}
              onChange={(e) => setNewDungeonTitle(e.target.value)}
              className="w-full rounded-lg border border-cyan-500/30 bg-slate-950 px-3 py-2 text-sm text-white"
            />
            <div className="grid grid-cols-2 gap-3">
              <select
                value={newDungeonRank}
                onChange={(e) => setNewDungeonRank(e.target.value as DungeonDoc['rank'])}
                className="rounded-lg border border-cyan-500/30 bg-slate-950 px-3 py-2 text-sm text-white"
              >
                {(['E', 'D', 'C', 'B', 'A', 'S', 'RED'] as const).map((r) => (
                  <option key={r} value={r}>
                    {r === 'RED' ? 'RED GATE' : `${r}-RANK`}
                  </option>
                ))}
              </select>
              <input
                type="number"
                min={5}
                max={1440}
                value={newDungeonMin}
                onChange={(e) => setNewDungeonMin(e.target.value)}
                placeholder="Minutes"
                className="rounded-lg border border-cyan-500/30 bg-slate-950 px-3 py-2 text-sm text-white"
              />
            </div>
            <input
              type="text"
              placeholder="Boss Name (e.g. Iron Golem)"
              value={newDungeonBoss}
              onChange={(e) => setNewDungeonBoss(e.target.value)}
              className="w-full rounded-lg border border-cyan-500/30 bg-slate-950 px-3 py-2 text-sm text-white"
            />
            <input
              type="text"
              placeholder="Objective (what photo proof is needed)"
              value={newDungeonObj}
              onChange={(e) => setNewDungeonObj(e.target.value)}
              className="w-full rounded-lg border border-cyan-500/30 bg-slate-950 px-3 py-2 text-sm text-white"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setShowAddDungeon(false)} className="rounded-lg px-4 py-2 text-sm text-slate-300">
                Cancel
              </button>
              <button type="submit" className="rounded-lg bg-cyan-400 px-4 py-2 text-sm font-bold text-slate-950">
                OPEN GATE
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Add Manual Meal Modal */}
      {showAddMeal && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/80 p-4">
          <form onSubmit={handleAddManualMeal} className="system-panel w-full max-w-md rounded-2xl p-5 space-y-3">
            <h3 className="font-mono text-base font-bold tracking-wider text-cyan-300">[ + LOG RATION ]</h3>
            <input
              type="text"
              required
              placeholder="Meal name (e.g. Nasi Ayam Dada)"
              value={newMealName}
              onChange={(e) => setNewMealName(e.target.value)}
              className="w-full rounded-lg border border-cyan-500/30 bg-slate-950 px-3 py-2 text-sm text-white"
            />
            <input
              type="number"
              value={newMealCal}
              onChange={(e) => setNewMealCal(e.target.value)}
              placeholder="Calories (kcal)"
              className="w-full rounded-lg border border-cyan-500/30 bg-slate-950 px-3 py-2 text-sm text-white"
            />
            <div className="grid grid-cols-3 gap-2">
              <input
                type="number"
                value={newMealP}
                onChange={(e) => setNewMealP(e.target.value)}
                placeholder="P (g)"
                className="rounded-lg border border-cyan-500/30 bg-slate-950 px-3 py-2 text-sm text-white"
              />
              <input
                type="number"
                value={newMealC}
                onChange={(e) => setNewMealC(e.target.value)}
                placeholder="C (g)"
                className="rounded-lg border border-cyan-500/30 bg-slate-950 px-3 py-2 text-sm text-white"
              />
              <input
                type="number"
                value={newMealF}
                onChange={(e) => setNewMealF(e.target.value)}
                placeholder="F (g)"
                className="rounded-lg border border-cyan-500/30 bg-slate-950 px-3 py-2 text-sm text-white"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setShowAddMeal(false)} className="rounded-lg px-4 py-2 text-sm text-slate-300">
                Cancel
              </button>
              <button type="submit" className="rounded-lg bg-cyan-400 px-4 py-2 text-sm font-bold text-slate-950">
                SAVE
              </button>
            </div>
          </form>
        </div>
      )}

      {busyText && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80">
          <div className="system-panel flex items-center gap-3 rounded-xl px-6 py-4 font-mono text-sm font-bold text-cyan-300">
            <Zap className="h-5 w-5 animate-pulse text-cyan-400" />
            {busyText}
          </div>
        </div>
      )}
    </div>
  );
}
