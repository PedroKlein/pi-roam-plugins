// One pet on the page: it lives its life, brings what its errand is, takes a poke or a stroke, and does what it is told.
import type { RequestView, SelectionRow, WorkspaceId } from "@earendil-works/pi-roam/v1";
import type { SessionSummary } from "@earendil-works/pi-roam/v1/sessions";
import { useLinks } from "@earendil-works/pi-roam/v1/web";
import { type CSSProperties, type ReactNode, useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import type { Act, Busy, Job, Owned, Place, Post, Said } from "../contract.ts";
import { useShown } from "./around.ts";
import { type Someone, useHear, useThoughts } from "./brain-here.ts";
import { ChatNote } from "./chat-note.tsx";
import { useHands } from "./hands.ts";
import { cardFor, JobNote, type Shown } from "./jobs.tsx";
import { isSecret } from "./memory.ts";
import { AskNote, Badge, ToldNote } from "./notes.tsx";
import { orderIn } from "./orders.ts";
import { isSame, type Mood, type Pet, type Trick } from "./pet.ts";
import styles from "./pets.module.css";
import { Posed } from "./posed.tsx";
import { freeSpot, isOutOfTheWay, othersOn, petOnPage } from "./room.ts";
import { anyOf, type Freedom, msOf, useRoutine } from "./routine.ts";
import { type Ended, sessionStateOf } from "./runs.ts";
import { areAlike, type Spot, spotsFor, wishIn } from "./spots.ts";
import { spriteSize } from "./sprite.tsx";
import type { Part } from "./talking.ts";
import { CHEER, PONDER, PURR, pokeOf, REST, RUN, SIGH, trickOf } from "./tricks.ts";
import { type Ground, type Grounds, useWalk } from "./walk.ts";
import { useWords } from "./words.ts";
import { type Aloft, isLedge, useWorld } from "./world.ts";

const GAP = 8;
const NOTE_WIDE = 340;
const ASIDE_MS = 1000;
const ASIDE_LOOKS = 2;
/** Where a hand holds it, from its feet up. */
const HELD = 0.5;
/** Pi shows who is there at the message box's top right corner. */
const CLEAR = 100;
/** How much of its picture two pets keep between them. */
const APART = 0.7;
const SAID_MS = 9000;
const POKES_MS = 4000;
const OBEYS_MS = 3 * 60_000;
const ACT_LOOK_MS = 120;
const GO_LEAST_MS = 400;
const SLEEP_S = 3600;
const RUN_S = 12;
const LONG_S = 60;
const TALK_KEPT = 12;
const NEAR = 260;
const REMEMBER = /^(?:please )?remember(?: that|:)? (?!when|how|me\b|to\b|what|who|why|where)(.+[^?])$/i;
const FORGET_ALL = /^(?:please )?forget (?:everything|all)[.!]?$/i;

const FEELS: Record<"happy" | "sorry" | "curious", Mood> = { happy: "done", sorry: "failed", curious: "calm" };

/** What a pet is up to, the most pressing first. */
export type Errand =
	| { readonly kind: "asleep" }
	| { readonly kind: "ask" | "nap"; readonly asked: readonly RequestView[] }
	| { readonly kind: "told"; readonly ended: Ended }
	| { readonly kind: "meet" }
	| { readonly kind: "work" | "free"; readonly working: readonly SelectionRow[] };

export interface ResidentProps {
	readonly owned: Owned;
	readonly errand: Errand;
	readonly grounds: Grounds;
	readonly isOver: boolean;
	/** Its place among the pets on the same ground. */
	readonly slot: number;
	readonly isAlone: boolean;
	/** The person's other pets on the page. */
	readonly others: readonly Pet[];
	/** The names of those it may go to by itself. */
	readonly company: readonly string[];
	/** Its part in a talk with another. */
	readonly part: Part | undefined;
	/** What a model gets to know of it. */
	readonly someone: Someone;
	/** How often another came to it. */
	readonly visits: number;
	readonly scale: number;
	readonly freedom: Freedom;
	readonly post: Post | undefined;
	/** Whether its note is open, and whether it opened by itself. */
	readonly open: "itself" | "pressed" | undefined;
	/** The session on screen when this pet looks after it. */
	readonly watched: SelectionRow | undefined;
	/** Between two remarks of a model about the work; none without. */
	readonly musesEvery: number | undefined;
	/** Says nothing by itself. */
	readonly isSilent: boolean;
	/** The session whose model it thinks with. */
	readonly thinksIn: WorkspaceId | undefined;
	readonly onOpen: (isOpen: boolean) => void;
	readonly onLater: () => void;
	readonly onPost: (change: Partial<Post>) => void;
	readonly onTold: (ended: Ended) => void;
	/** Everything that waits for the person, also what another pet brings. */
	readonly asked: readonly RequestView[];
	/** The sessions and places the person can mean. */
	readonly spots: readonly Spot[];
	/** It will tell when a run in this session ends. */
	readonly onPromise: (session: WorkspaceId) => void;
	/** For that long; wakes it with 0. */
	readonly onSleep: (ms: number) => void;
	readonly onLearn: (trick: Trick) => void;
	readonly onForget: (name: string) => void;
	readonly onRemember: (text: string) => void;
	/** Forgets what it remembers at these places, from 1; everything without. */
	readonly onUnremember: (places?: readonly number[]) => void;
	readonly onVisit: (visit: Visit) => void;
}

/** It got to another pet. */
export interface Visit {
	readonly name: string;
	readonly about: string | undefined;
	readonly scene: string;
	readonly isTold: boolean;
}

/** `isOwn` when nobody told it to. */
type Doing = Act & { readonly isOwn?: boolean };

export function Resident(props: ResidentProps): ReactNode {
	const { owned, errand, grounds, isOver, slot, isAlone, scale, post, open, watched, musesEvery, isSilent, thinksIn } =
		props;

	const {
		others,
		company,
		part,
		someone,
		onRemember,
		onUnremember,
		visits,
		onOpen,
		onLater,
		onPost,
		onTold,
		onSleep,
		onLearn,
		onForget,
		onVisit,
		asked,
		spots,
		onPromise,
	} = props;

	const t = useWords();
	const links = useLinks();
	const here = useShown();
	const { pet } = owned;
	const without = post?.without ?? NOTHING;
	const worn = useMemo(() => withoutParts(pet, without), [pet, without]);
	const isOpen = open !== undefined;
	const [width, height] = spriteSize(pet, scale);
	const busy = post?.busy;
	const hasOrder = isBound(busy?.act);
	const world = useWorld({ width, height });
	const isFree = errand.kind === "free" || errand.kind === "work";
	const seat = isFree ? world.seat : undefined;
	const floor = isOver ? grounds.box : (grounds.rail ?? grounds.box);
	const ground = seat?.ground ?? floor;
	const room = Math.max(0, floor.right - floor.left - width);
	const range = isOver ? Math.max(0, room - CLEAR) : room;

	const [acts, setActs] = useState<readonly Doing[]>([]);
	const [learned, setLearned] = useState<Trick>();
	const [draft, setDraft] = useState("");
	/** What its note shows instead of the chat. */
	const [job, setJob] = useState<Shown>();
	/** Its chat is open although it brings a question. */
	const [isAside, setAside] = useState(false);
	const [talk, setTalk] = useState<readonly Said[]>([]);
	const [said, say] = useForAWhile<string>(SAID_MS);
	const [isObeying, obey] = useForAWhile<true>(OBEYS_MS);
	const [hearts, setHearts] = useState(0);
	const [pokes, setPokes] = useState({ count: 0, all: 0, at: 0 });
	const [isReached, setReached] = useState(false);
	const { hear, giveUp, isThinking } = useHear();
	const orders = useRef(0);
	const visited = useRef<string>(undefined);

	const scene = () =>
		sceneOf({
			errand,
			watched,
			without,
			others,
			busy,
			where: seat === undefined ? floor.name : "something on the page",
		});

	const { hasThought, takeThought } = useThoughts(
		someone,
		musesEvery === undefined ? undefined : watched,
		scene,
		musesEvery ?? 0,
	);

	const isAsking = errand.kind === "ask" || errand.kind === "nap";
	const isChatting = open === "pressed" && (isFree || errand.kind === "asleep" || (isAsking && isAside));
	const isActing = acts.length > 0;
	const isHeld = !isActing && ((open === "pressed" && !hasOrder) || (isReached && isFree));

	const mayStroll = props.freedom === "explore" || props.freedom === "wander";
	const ownFreedom = isObeying && mayStroll ? "pace" : props.freedom;

	const routine = useRoutine(
		pet,
		errand.kind === "told" && errand.ended.failed !== undefined ? "failed" : errand.kind,
		{
			freedom: hasOrder ? "stay" : ownFreedom,
			isHeld: (isOpen && !hasOrder) || isActing || isThinking || isReached || part !== undefined,
			start: post?.at,
			isUp: seat !== undefined,
			busy: busy?.act.trick === undefined ? undefined : trickOf(pet, busy.act.trick),
			isThere: () => shown.isThere,
			hasNews: hasThought,
			explore: () => world.seek("around", false),
			pace: world.pace,
			comeDown: world.leave,
			isSilent,
			hasCompany: company.length > 0,
			visit: () => {
				const visit = anyOf(company);

				if (visit !== undefined) {
					setActs([{ visit, isOwn: true }]);
				}
			},
			line: () => {
				if (isSilent) {
					return undefined;
				}

				const thought = takeThought();

				if (thought !== undefined) {
					return { say: thought.say, mood: thought.feels === undefined ? "calm" : FEELS[thought.feels] };
				}

				const own = anyOf(errand.kind === "work" ? pet.says?.work : pet.says?.calm);

				return own === undefined ? undefined : { say: own, mood: "calm" };
			},
		},
	);

	const { now, settle, perform, cheer } = routine;
	const home = isOver ? room - CLEAR - slot * (width + GAP) : Math.min(room, slot * (width - GAP));
	const onFloor = Math.round(floor.left + (now.at === undefined ? Math.max(0, home) : now.at * range));
	const x = seat === undefined ? onFloor : ground.left + seat.offset;
	const glance = useGlance(x + width / 2, ground.bottom + height / 2);
	const left = now.left ?? (isFree ? part?.left : undefined) ?? (isFree && now.mood === "calm" ? glance : undefined);
	const goal = { ground, x, mood: now.mood, left, look: world.look, isHurried: busy?.act.trick === RUN };
	const { shown, body, carry, drop } = useWalk(pet, goal, grounds, width, { isHeld });

	const { leave } = world;

	useEffect(() => {
		if (!isFree) {
			leave();
		}
	}, [isFree, leave]);

	useEndOf(watched, (ended) => {
		if (isFree && !isHeld && !isActing && props.freedom !== "still") {
			perform(ended === "failed" ? SIGH : CHEER);
		}
	});

	const blocked = useRef(0);

	const stepAside = useEffectEvent(() => {
		const near = othersOn(body.current, ground.name);
		const isIn = (spot: number) => near.some((other) => Math.abs(other.x - spot) < width * APART);
		const isInAnother = near.some((other) => other.isFirst && Math.abs(other.x - x) < width * APART);
		const isBlocking = isInAnother || (seat === undefined && !isOutOfTheWay(floor, x, { width, height }));
		blocked.current = isBlocking ? blocked.current + 1 : 0;

		// A page that loads or changes has things there for a moment.
		if (blocked.current < ASIDE_LOOKS) {
			return;
		}

		if (seat !== undefined) {
			if (!world.pace()) {
				leave();
			}
		} else {
			const at = freeSpot(
				floor,
				range,
				(x - floor.left) / Math.max(1, range),
				{ width, height },
				(spot) => !isIn(spot),
			);

			if (at !== undefined) {
				settle(at);
			}
		}
	});

	const mayBeInTheWay = isFree && !isHeld && !isActing && shown.isThere;

	useEffect(() => {
		if (!mayBeInTheWay) {
			return undefined;
		}

		const timer = setInterval(stepAside, ASIDE_MS);

		return () => {
			clearInterval(timer);
		};
	}, [mayBeInTheWay]);

	const goTo = (place: Place) => {
		obey(true);

		if (place !== "box" && place !== "home" && place !== "corner") {
			settle(now.at);

			if (!world.seek(place satisfies Aloft, true)) {
				say(t("cantGetThere"));
			}

			return;
		}

		world.leave();
		const isLeft = place !== "box" && grounds.rail !== undefined;
		const at = { box: 0.75, home: undefined, corner: isLeft ? 0 : 1 }[place];
		settle(at);
		onPost({ over: !isLeft, at });
	};

	/** Goes to a side of another pet; whether it can. */
	const goToPet = (name: string, isOwn: boolean): boolean => {
		const other = others.some((one) => isSame(one.name, name)) ? petOnPage(name) : undefined;

		if (other === undefined) {
			return false;
		}

		// Where it is going, when it is on its way.
		const at = Number(other.dataset["goalX"]);
		const on = other.dataset["goal"] ?? "";

		if (!isOwn) {
			obey(true);
		} else if (!isLedge(on) && on !== floor.name) {
			return false;
		}

		if (isLedge(on)) {
			settle(now.at);

			return world.join(on, at);
		}

		world.leave();
		const { rail, box } = grounds;
		const isHome = on === rail?.name;
		const onto = isHome ? rail : box;
		const reach = Math.max(1, onto.right - onto.left - width - (isHome ? 0 : CLEAR));
		const spot = (at + width <= onto.left + reach ? at + width : at - width) - onto.left;
		const beside = Math.min(1, Math.max(0, spot / reach));
		settle(beside);

		if (!isOwn) {
			onPost({ over: !isHome, at: beside });
		}

		return true;
	};

	/** Starts `act`, and answers how long it takes at least. */
	const begin = useEffectEvent((what: Doing): number => {
		const { go, trick, be, off = [], on = [], visit, forget, isOwn = false, for: seconds } = what;

		if (go !== undefined) {
			goTo(go);
		}

		if (be === "asleep" || be === "awake") {
			onSleep(be === "asleep" ? (seconds ?? SLEEP_S) * 1000 : 0);
		}

		if ((be === "stay" && seconds === undefined) || be === "free") {
			obey(undefined);
			onPost({ stays: be === "stay" });
		}

		if (off.length > 0 || on.length > 0) {
			onPost({ without: [...new Set([...without, ...off])].filter((name) => !on.includes(name)) });
		}

		if (visit !== undefined) {
			visited.current = goToPet(visit, isOwn) ? visit : undefined;

			if (visited.current === undefined && !isOwn) {
				say(t("cantGetThere"));
			}
		}

		if (forget !== undefined) {
			onForget(forget);
		}

		const known = [learned].find((one) => one?.name === trick) ?? trickOf(pet, trick ?? "");

		// What goes on for a time begins once it is where it should be.
		const once = seconds === undefined && known?.name !== RUN ? known : undefined;

		if (once !== undefined) {
			perform(once);
		}

		return Math.max(go === undefined && visit === undefined ? 0 : GO_LEAST_MS, once === undefined ? 0 : msOf(once));
	});

	const isThereNow = useEffectEvent(() => shown.isThere);

	const finish = useEffectEvent((done: Doing) => {
		const [, ...rest] = acts;

		if (acts[0] !== done) {
			return;
		}

		const seconds = done.for ?? (done.trick === RUN ? RUN_S : undefined);

		if (seconds === undefined || done.be === "asleep") {
			setActs(rest);
		} else {
			setActs([]);
			onPost({ busy: { act: done, until: Date.now() + seconds * 1000, next: rest } });
		}

		if (done.visit !== undefined && visited.current === done.visit) {
			onVisit({ name: done.visit, about: done.about, scene: scene(), isTold: done.isOwn !== true });
		}

		// Kept once it was shown: the first trick turns the pet everyone starts with into one of the person's own.
		if (learned !== undefined && rest.length === 0) {
			setLearned(undefined);
			onLearn(learned);
		}
	});

	const [act] = acts;

	useEffect(() => {
		if (act === undefined) {
			return undefined;
		}

		const until = performance.now() + begin(act);

		const timer = setInterval(() => {
			if (performance.now() >= until && ((act.go === undefined && act.visit === undefined) || isThereNow())) {
				finish(act);
			}
		}, ACT_LOOK_MS);

		return () => {
			clearInterval(timer);
		};
	}, [act]);

	const endBusy = useEffectEvent(() => {
		if (busy === undefined) {
			return;
		}

		onPost({ busy: undefined });
		setActs([...putBackAfter(busy), ...busy.next]);

		if (isFree && hasOrder) {
			perform(REST);

			if ((busy.act.for ?? 0) >= LONG_S) {
				say(t("timeIsUp"));
			}
		}
	});

	const until = busy?.until;

	useEffect(() => {
		if (until === undefined) {
			return undefined;
		}

		const timer = setTimeout(endBusy, Math.max(0, until - Date.now()));

		return () => {
			clearTimeout(timer);
		};
	}, [until]);

	/** Does `next` instead of what it was at. */
	const start = (next: readonly Act[]) => {
		if (next.length === 0) {
			return;
		}

		const isStop = next[0]?.be === "done";
		const isReplaced = hasOrder || isStop || next.some((one) => one.for !== undefined || one.trick === RUN);

		if (busy === undefined || !isReplaced) {
			setActs(next.map((one) => (one.be === "done" ? { be: "stay" } : one)));

			return;
		}

		perform(REST);
		onPost({ busy: undefined });
		setActs([...putBackAfter(busy), ...(isStop ? next.slice(1) : next)]);
	};

	const answer = (text: string | undefined) => {
		say(text);

		if (text !== undefined) {
			setTalk((before) => [...before, { who: "pet", text } as const].slice(-TALK_KEPT));
		}
	};

	const stroke = () => {
		setHearts((before) => before + 1);
		cheer();
		perform(PURR);
		say(anyOf(pet.says?.petted));
	};

	const greet = useEffectEvent(() => {
		if (isFree && !isActing) {
			perform(pokeOf(pet, 1));
			say(anyOf(pet.says?.poked) ?? t("poked"));
		}
	});

	useEffect(() => {
		if (visits > 0) {
			greet();
		}
	}, [visits]);

	const goThere = (to: Spot, words?: string) => {
		setJob({ kind: "there", to, from: spots.find(({ workspace }) => workspace === here), say: words });
		links.open({ kind: "workspace", workspace: to.workspace });
	};

	const goToOneOf = (found: readonly Spot[], words?: string) => {
		const [only, more] = found;

		if (only === undefined) {
			answer(t("cantFind"));
		} else if (more === undefined) {
			goThere(only, words);
		} else {
			setJob({ kind: "which", among: found });
		}
	};

	/** Says that something is the person's to do, and brings them to it. */
	const offer = (where: string) => {
		const [question, more] = asked;
		const [named] = spotsFor(where, spots);
		const to = named ?? spots.find(({ workspace }) => workspace === question?.workspace);

		if (named === undefined && more !== undefined) {
			setJob({ kind: "waits" });
		} else {
			setJob({ kind: "offer", to: to?.workspace === here ? undefined : to });
		}
	};

	const take = (wanted: Job, text: string, words: string | undefined) => {
		const { do: what, where = "" } = wanted;

		if (what === "waits") {
			setJob({ kind: "waits" });
		} else if (what === "open") {
			goToOneOf(spotsFor(where, spots), words);
		} else if (what === "offer") {
			// A model may name another session than the person did.
			offer(areAlike(where, text) ? where : "");
		} else {
			setJob(cardFor(wanted, text, spots, here === "inbox" ? undefined : here));
		}
	};

	const tell = async (text: string) => {
		setTalk((before) => [...before, { who: "person", text } as const].slice(-TALK_KEPT));

		const order = orderIn(
			text,
			pet,
			others.map(({ name }) => name),
		);

		const wish = order === undefined ? wishIn(text, spots) : undefined;
		const mine = ++orders.current;
		giveUp();

		const [, toKeep] = REMEMBER.exec(text) ?? [];

		if (toKeep !== undefined) {
			onRemember(`"${toKeep}"`);
			answer(t(isSecret(toKeep) ? "keepsNoSecrets" : "willRemember"));
		} else if (FORGET_ALL.test(text)) {
			onUnremember();
			answer(t("forgotAll"));
		} else if (order === "petted") {
			stroke();
		} else if (order !== undefined) {
			answer(anyOf([t("okay"), t("onMyWay"), t("yesBoss")]));
			start(order);
		} else if (wish !== undefined) {
			if (wish.kind === "waits") {
				setJob(wish);
			} else if (wish.kind === "offer") {
				offer(wish.where);
			} else {
				goToOneOf(wish.among);
			}
		} else if (thinksIn === undefined) {
			say(t("cantThink"));
		} else {
			perform(PONDER);

			const told = await hear(thinksIn, someone, {
				text,
				talk: [...talk],
				scene: scene(),
				others: others.map(({ name }) => name),
			});

			// It was told something else meanwhile.
			if (orders.current !== mine) {
				return;
			}

			perform(REST);

			if (told === undefined) {
				say(t("cantThink"));

				return;
			}

			const made = told.learned;
			const isShown = made === undefined || told.acts.some(({ trick }) => trick === made.name);
			setLearned(made);

			if (told.unremember !== undefined) {
				onUnremember(told.unremember);
			}

			if (told.remember !== undefined) {
				onRemember(told.remember);
			}

			answer(told.say);

			if (told.job !== undefined) {
				take(told.job, text, told.say);
			}

			start(isShown ? told.acts : [...told.acts, { trick: made.name }]);
		}
	};

	const waiting = isAsking ? errand.asked : NONE;

	const poke = (at: number) => {
		if (errand.kind === "told" || errand.kind === "meet") {
			onOpen(!isOpen);

			return;
		}

		setAside(waiting.length > 0 && isOpen);

		if (waiting.length > 0 && !isOpen) {
			onOpen(true);

			return;
		}

		const count = at - pokes.at < POKES_MS ? pokes.count + 1 : 1;
		setPokes({ count, all: pokes.all + 1, at });
		// A message that wasn't sent is never lost.
		setJob((before) => (before?.kind === "card" ? before : undefined));
		onOpen(true);

		if (isFree && !isActing) {
			perform(pokeOf(pet, count));
			say(anyOf(pet.says?.poked) ?? t("poked"));
		}
	};

	const hands = useHands({
		onPoke: () => {
			poke(performance.now());
		},
		onStroke: () => {
			if (isFree && !isActing) {
				stroke();
			}
		},
		onCarry: ({ x: handX, y }) => {
			orders.current += 1;
			giveUp();
			setActs([]);
			onOpen(false);
			carry({ x: handX - width / 2, bottom: window.innerHeight - y - height * HELD });
		},
		onDrop: ({ x: handX, y }) => {
			const under = isFree ? world.settleUnder(handX, y) : undefined;

			if (under !== undefined) {
				obey(true);
				drop(under.ground, under.ground.left + under.offset);

				return;
			}

			world.leave();
			const { rail, box } = grounds;
			const isHome = rail !== undefined && handX < rail.right;
			const onto: Ground = isHome ? rail : box;
			const reach = Math.max(1, onto.right - onto.left - width - (isHome ? 0 : CLEAR));
			const at = Math.min(1, Math.max(0, (handX - width / 2 - onto.left) / reach));
			settle(at);
			onPost({ over: !isHome, at });
			drop(onto, Math.round(onto.left + at * reach));
		},
	});

	const leaveOff = useEffectEvent((event: Event) => {
		const isOutside = !(event.target instanceof Node) || body.current?.contains(event.target) !== true;

		if (event instanceof KeyboardEvent ? event.key === "Escape" : isChatting && isOutside && job?.kind !== "card") {
			onOpen(false);
		}
	});

	useEffect(() => {
		if (!isOpen) {
			return undefined;
		}

		document.addEventListener("keydown", leaveOff);
		document.addEventListener("pointerdown", leaveOff);

		return () => {
			document.removeEventListener("keydown", leaveOff);
			document.removeEventListener("pointerdown", leaveOff);
		};
	}, [isOpen]);

	const isThere = open === "pressed" || (shown.ground === ground.name && shown.isThere);

	const note = () => {
		const own = part === undefined ? (said ?? now.line) : (part.line ?? (part.hasBegun ? undefined : said));
		const line = isFree ? own : undefined;

		const isOnItsWay = isActing && !shown.isThere;

		if (isChatting && job !== undefined) {
			return (
				<JobNote
					asked={asked}
					onClose={() => {
						onOpen(false);
					}}
					onGo={goThere}
					onSend={onPromise}
					onShow={setJob}
					shown={job}
					spots={spots}
				/>
			);
		}

		if (isChatting) {
			return (
				<ChatNote
					isAsleep={errand.kind === "asleep"}
					isThinking={isThinking}
					line={isFree ? own : said}
					onClose={() => {
						onOpen(false);
					}}
					onText={setDraft}
					onTell={(text) => void tell(text)}
					pet={pet}
					pokes={pokes.all}
					text={draft}
					working={errand.kind === "work" ? errand.working : []}
				/>
			);
		}

		if (!isThere && !isOnItsWay) {
			return null;
		}

		if (errand.kind === "told") {
			return <ToldNote ended={errand.ended} key={errand.ended.session} onDone={onTold} pet={pet} />;
		}

		if (isOpen && waiting.length > 0) {
			return (
				<AskNote
					asked={waiting}
					folds={open === "itself"}
					onClose={() => {
						onOpen(false);
					}}
					onLater={onLater}
					pet={pet}
				/>
			);
		}

		return line === undefined ? null : <p className={styles["line"]}>{line}</p>;
	};

	const side = () => {
		const { isRight, isHigh } = shown;

		if (isHigh) {
			// Away from the pet it talks to.
			return (part === undefined ? isRight : !part.left) ? "before-down" : "after-down";
		}

		if (isChatting || part !== undefined || seat !== undefined || !shown.isThere) {
			return isRight ? "above" : "above-start";
		}

		if (!isOver) {
			return isAlone ? "after" : "above-start";
		}

		return isAlone && x > NOTE_WIDE ? "before" : "above";
	};

	const style: CSSProperties & Record<"--above", string> = {
		inlineSize: width,
		blockSize: height,
		"--above": `${String(ground.bottom + height)}px`,
	};

	return (
		<div
			className={styles["resident"]}
			data-doing={errand.kind}
			data-goal={ground.name}
			data-goal-x={x}
			data-ground={shown.ground}
			data-pet={pet.name}
			ref={body}
			style={style}
		>
			<button
				aria-expanded={isOpen}
				aria-label={waiting.length > 0 ? t("petWaits", pet.name, waiting.length) : pet.name}
				className={styles["body"]}
				{...hands}
				onPointerEnter={() => {
					setReached(true);
				}}
				onPointerLeave={() => {
					setReached(false);
				}}
				type="button"
			>
				<Posed pet={worn} scale={scale} shown={shown} step={routine.step} trick={routine.trick} />
				{hearts === 0 ? null : <Hearts key={hearts} />}
			</button>
			{waiting.length > 0 && !(isOpen && isThere) ? <Badge count={waiting.length} /> : null}
			<div aria-live="polite" className={styles["said"]} data-side={side()}>
				{note()}
			</div>
		</div>
	);
}

const NONE: readonly RequestView[] = [];
const NOTHING: readonly string[] = [];

function Hearts(): ReactNode {
	return (
		<span aria-hidden="true" className={styles["hearts"]} data-pet-hearts="">
			<i>♥</i>
			<i>♥</i>
			<i>♥</i>
		</span>
	);
}

/** What it took off for a time it puts on again. */
function putBackAfter({ act: { off } }: Busy): readonly Act[] {
	return off === undefined ? [] : [{ on: off }];
}

/** Whether it can't do as it likes meanwhile. */
function isBound(act: Act | undefined): boolean {
	return (
		act !== undefined &&
		(act.trick !== undefined || act.go !== undefined || act.visit !== undefined || act.be === "stay")
	);
}

function withoutParts(pet: Pet, without: readonly string[]): Pet {
	return without.length === 0 || "sheet" in pet
		? pet
		: { ...pet, parts: pet.parts.filter(({ name }) => !without.includes(name)) };
}

/** What it sees, in words for a model. */
function sceneOf(props: {
	readonly errand: Errand;
	readonly watched: SelectionRow | undefined;
	readonly without: readonly string[];
	readonly others: readonly Pet[];
	readonly busy: Busy | undefined;
	readonly where: string;
}): string {
	const { errand, watched, without, others, busy, where } = props;
	const spots: Partial<Record<string, string>> = { rail: "the foot of the sidebar", box: "the message box" };
	const working = errand.kind === "work" ? errand.working.map(({ name }) => `"${name}"`) : [];
	const now = new Date().toLocaleString("en", { weekday: "long", hour: "2-digit", minute: "2-digit" });

	return [
		`It is ${now} where the person is. You are on ${spots[where] ?? where}.`,
		watched === undefined
			? ""
			: `The session on the screen is "${watched.name}". ${sessionStateOf(watched, Date.now())}`,
		others.length === 0
			? "No other pet is here."
			: `Other pets here: ${others.map(({ name, about }) => `${name} (${about})`).join("; ")}.`,
		busy === undefined
			? ""
			: `You were told to do this for a time: ${JSON.stringify(busy.act)}. Left: ${String(Math.ceil((busy.until - Date.now()) / 1000))} seconds.`,
		without.length === 0 ? "" : `You took off: ${without.join(", ")}.`,
		working.length === 0 ? "No agent works right now." : `Agents work in: ${working.join(", ")}.`,
	]
		.join(" ")
		.slice(0, 2000);
}

/** Calls `react` when the run on the screen ends, but not when another session comes on it. */
function useEndOf(watched: SelectionRow | undefined, react: (ended: "answered" | "failed") => void): void {
	const { busy = 0, answeredAt = 0, run } = (watched?.summary ?? {}) as Partial<SessionSummary>;
	const row = watched?.row;
	const before = useRef({ row, busy, answeredAt });
	const onEnd = useEffectEvent(react);

	useEffect(() => {
		const was = before.current;
		before.current = busy > 0 && was.row === row && was.busy > 0 ? was : { row, busy, answeredAt };

		if (was.row !== row || was.busy === 0 || busy > 0) {
			return;
		}

		if (run === "failed") {
			onEnd("failed");
		} else if (answeredAt > was.answeredAt) {
			onEnd("answered");
		}
	}, [row, busy, answeredAt, run]);
}

/** A value that is forgotten after `ms`. */
function useForAWhile<T>(ms: number) {
	const [held, setHeld] = useState<{ readonly value: T | undefined }>({ value: undefined });

	useEffect(() => {
		if (held.value === undefined) {
			return undefined;
		}

		const timer = setTimeout(setHeld, ms, { value: undefined });

		return () => {
			clearTimeout(timer);
		};
	}, [held, ms]);

	return [
		held.value,
		(value: T | undefined) => {
			setHeld({ value });
		},
	] as const;
}

/** Whether a pointer that comes near is on its left; `undefined` while none is near. */
function useGlance(x: number, up: number): boolean | undefined {
	const [isLeft, setLeft] = useState<boolean>();
	const at = useRef({ x, up });

	useEffect(() => {
		at.current = { x, up };
	}, [x, up]);

	useEffect(() => {
		const look = ({ clientX, clientY }: PointerEvent) => {
			const { x: own, up: high } = at.current;
			const far = Math.hypot(clientX - own, window.innerHeight - clientY - high);

			// A pointer right over it is a hand: it holds still for that.
			if (Math.abs(clientX - own) > 40 || far > NEAR) {
				setLeft(far > NEAR ? undefined : clientX < own);
			}
		};

		document.addEventListener("pointermove", look, { passive: true });

		return () => {
			document.removeEventListener("pointermove", look);
		};
	}, []);

	return isLeft;
}
