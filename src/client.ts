import type { CardsInfoMethod } from './types/card'
import type { StoreMediaFileMethod } from './types/media'
import type {
	Actions,
	ActionsWithoutParams,
	ActionsWithParams,
	AnkiConnectVersion,
	ParamsForAction,
	ResponseForAction,
	ResultForAction,
} from './types/shared'
import { AnkiConnectUnreachableError } from './errors'
import { launchAnkiApp } from './utilities/launcher'
import { ENVIRONMENT, PLATFORM } from './utilities/platform'

/**
 * Subset of built-in Fetch interface that's actually used by Anki, for ease of
 * external re-implementation when passing a custom fetch function to
 * YankiClient.
 */
export type YankiFetchAdapter = (
	input: string,
	init?: {
		body?: string
		headers?: Record<string, string>
		method?: string
		mode?: RequestMode
	},
) => Promise<
	| undefined
	| {
			headers: Headers | Record<string, string>
			// eslint-disable-next-line ts/no-explicit-any
			json: () => Promise<any>
			status: number
	  }
>

/** Optional options to pass when instantiating a new YankiConnect instance. */
export type YankiConnectOptions = {
	/**
	 * Attempt to open the desktop Anki.app if it's not already running.
	 *
	 * - `true` will always attempt to open Anki _when a request is made_. This
	 *   might introduce significant latency on the first launch. If Anki still
	 *   can't be reached after repeated launch attempts, the request throws an
	 *   `AnkiConnectUnreachableError`.
	 * - `false` will never attempt to open Anki. Requests will fail until
	 *   something or someone else opens the Anki app.
	 * - `immediately` is a special option that will open Anki when the client is
	 *   instantiated.
	 *
	 * The Anki desktop app must be running for the client and the underlying
	 * AnkiConnect service to work.
	 *
	 * Currently supported on macOS only.
	 *
	 * The client does not attempt to close the app.
	 *
	 * @default false
	 */
	autoLaunch: 'immediately' | boolean
	/**
	 * Advanced option to customize the resource fetch implementation used to make
	 * requests to AnkiConnect.
	 *
	 * Note that the signature reflects the subset of the built-in Fetch interface
	 * that's actually used by yanki-connect.
	 *
	 * The exact signature of this option is subject to change in the future.
	 *
	 * @default fetch
	 */
	fetchAdapter: undefined | YankiFetchAdapter
	/**
	 * Host where the AnkiConnect service is running.
	 *
	 * @default 'http://127.0.0.1'
	 */
	host: string
	/**
	 * AnkiConnect security key (optional)
	 *
	 * @default undefined
	 */
	key: string | undefined
	/**
	 * Port where the AnkiConnect service is running.
	 *
	 * @default 8765
	 */
	port: number
	/**
	 * AnkiConnect API version.
	 *
	 * Only API version 6 is supported for now.
	 *
	 * @default 6
	 */
	version: AnkiConnectVersion
}

export const defaultYankiConnectOptions: YankiConnectOptions = {
	autoLaunch: false,
	fetchAdapter: fetch.bind(globalThis),
	host: 'http://127.0.0.1',
	key: undefined,
	port: 8765,
	version: 6,
}

/**
 * **YankiConnect is a client for the legacy [AnkiConnect
 * API](https://git.sr.ht/~foosoft/anki-connect/tree/26.11.22.0/item/API_LEGACY.md)**.
 *
 * It implements every legacy endpoint from AnkiConnect version 26.11.22.0,
 * released 2026-11-22.
 *
 * Most inline documentation is by the AnkiConnect authors, taken from [the
 * legacy API
 * reference](https://git.sr.ht/~foosoft/anki-connect/tree/26.11.22.0/item/API_LEGACY.md)
 * and [the 25.11.9.0
 * readme](https://git.sr.ht/~foosoft/anki-connect/tree/25.11.9.0/item/README.md).
 * Notes on version-specific behavior are Yanki Connect's own.
 */
export class YankiConnect {
	/**
	 * **Card Actions**
	 *
	 * [Documentation](https://git.sr.ht/~foosoft/anki-connect/tree/26.11.22.0/item/API_LEGACY.md#card-actions)
	 */
	public readonly card = {
		/**
		 * Answer cards. Ease is between 1 (Again) and 4 (Easy). Will start the
		 * timer immediately before answering. Returns true if card exists, `false`
		 * otherwise.
		 *
		 * Cards that cannot be answered, such as suspended cards, also return
		 * `false` and stay unchanged. AnkiConnect 25.11.9.0 and earlier answer
		 * suspended cards, taking them out of suspension, and 26.10.11.0 through
		 * 26.11.19.0 stop with an error at the first such card. An invalid ease
		 * fails the request before any card is answered, except in 26.11.19.0 and
		 * earlier, which first answer the cards before it.
		 *
		 * @minimumAnki 2.1.45
		 * @minimumAnkiConnect 23.10.29.0
		 * @see {@link https://git.sr.ht/~foosoft/anki-connect/tree/23.10.29.0/item/plugin/__init__.py#L1534}
		 */
		answerCards: this.build('answerCards'),
		/**
		 * Returns an array indicating whether each of the given cards is due (in
		 * the same order). Note: cards in the learning queue with a large interval
		 * (over 20 minutes) are treated as not due until the time of their interval
		 * has passed, to match the way Anki treats them when reviewing.
		 *
		 * @minimumAnki 2.1.15
		 * @minimumAnkiConnect 22.2.19.0
		 * @see {@link https://git.sr.ht/~foosoft/anki-connect/tree/22.2.19.0/item/plugin/__init__.py#L896}
		 */
		areDue: this.build('areDue'),
		/**
		 * Returns an array indicating whether each of the given cards is suspended
		 * (in the same order). If card doesn’t exist returns `null`.
		 *
		 * @minimumAnki 2.1.15
		 * @minimumAnkiConnect 22.2.19.0
		 * @see {@link https://git.sr.ht/~foosoft/anki-connect/tree/22.2.19.0/item/plugin/__init__.py#L884}
		 */
		areSuspended: this.build('areSuspended'),
		/**
		 * Returns a list of objects containing for each card ID the card fields,
		 * front and back sides including CSS, note type, the note that the card
		 * belongs to, and deck name, last modification timestamp as well as ease
		 * and interval.
		 *
		 * The optional `fields` list selects top-level card record properties (for
		 * example, `["cardId", "fields", "queue", "type"]`). Omitting it returns
		 * the complete record; `[]` returns an empty object for each card. Unknown
		 * property names are ignored. Missing cards remain `{}`, and input order
		 * and duplicates are preserved. Filtering skips rendering and scheduler
		 * prediction when their results are not requested.
		 *
		 * Later releases added the optional `fields` parameter (26.10.12.2) and the
		 * `flags` (24.11.5.0) and `nextReviews` (24.6.17.0) response fields.
		 *
		 * Includes the empty object returned for unknown card IDs; earlier releases
		 * fail there on Anki 2.1.55 and later. AnkiConnect 24.6.17.0 and 24.7.25.0
		 * fail on Anki 2.1.50 through 2.1.54 while computing `nextReviews`.
		 *
		 * @minimumAnki 2.1.55
		 * @minimumAnkiConnect 23.2.5.0
		 * @see {@link https://git.sr.ht/~foosoft/anki-connect/tree/23.2.5.0/item/plugin/__init__.py#L1360}
		 * @see {@link https://github.com/ankitects/anki/blob/2.1.55/proto/anki/scheduler.proto}
		 */
		cardsInfo: this.build('cardsInfo') as CardsInfoMethod,
		/**
		 * Returns a list of objects containing for each card ID the modification
		 * time. This function is about 15 times faster than executing `cardsInfo`.
		 *
		 * Includes the empty object returned for unknown card IDs; earlier releases
		 * fail there on Anki 2.1.55 and later.
		 *
		 * @minimumAnki 2.1.45
		 * @minimumAnkiConnect 23.2.5.0
		 * @see {@link https://git.sr.ht/~foosoft/anki-connect/tree/23.2.5.0/item/plugin/__init__.py#L1406}
		 */
		cardsModTime: this.build('cardsModTime'),
		/**
		 * Returns an unordered array of note IDs for the given card IDs. For cards
		 * with the same note, the ID is only given once in the array.
		 *
		 * @minimumAnki 2.1.15
		 * @minimumAnkiConnect 22.2.19.0
		 * @see {@link https://git.sr.ht/~foosoft/anki-connect/tree/22.2.19.0/item/plugin/__init__.py#L1344}
		 */
		cardsToNotes: this.build('cardsToNotes'),
		/**
		 * Returns an array of card IDs for a given query. Functionally identical to
		 * `guiBrowse` but doesn’t use the GUI for better performance.
		 *
		 * @minimumAnki 2.1.15
		 * @minimumAnkiConnect 22.2.19.0
		 * @see {@link https://git.sr.ht/~foosoft/anki-connect/tree/22.2.19.0/item/plugin/__init__.py#L1137}
		 */
		findCards: this.build('findCards'),
		/**
		 * Forget cards, making the cards new again.
		 *
		 * Missing card IDs are ignored, except in AnkiConnect 26.10.11.0 through
		 * 26.11.19.0, which return an error.
		 *
		 * @minimumAnki 2.1.15
		 * @minimumAnkiConnect 22.2.19.0
		 * @see {@link https://git.sr.ht/~foosoft/anki-connect/tree/22.2.19.0/item/plugin/__init__.py#L1210}
		 */
		forgetCards: this.build('forgetCards'),
		/**
		 * Returns an array with the ease factor for each of the given cards (in the
		 * same order).
		 *
		 * @minimumAnki 2.1.15
		 * @minimumAnkiConnect 22.2.19.0
		 * @see {@link https://git.sr.ht/~foosoft/anki-connect/tree/22.2.19.0/item/plugin/__init__.py#L838}
		 */
		getEaseFactors: this.build('getEaseFactors'),
		/**
		 * Returns an array of the most recent intervals for each given card ID, or
		 * a 2-dimensional array of all the intervals for each given card ID when
		 * complete is `true`. Negative intervals are in seconds and positive
		 * intervals in days.
		 *
		 * @minimumAnki 2.1.15
		 * @minimumAnkiConnect 22.2.19.0
		 * @see {@link https://git.sr.ht/~foosoft/anki-connect/tree/22.2.19.0/item/plugin/__init__.py#L912}
		 */
		getIntervals: this.build('getIntervals'),
		/**
		 * Make cards be “relearning”.
		 *
		 * On Anki 2.1.15 through 2.1.44, AnkiConnect 22.2.19.0 supports it.
		 * 26.11.22.0 supports it on Anki 2.1.20 through 2.1.40, but on 2.1.41
		 * through 2.1.44 it returns without putting the cards into relearning.
		 *
		 * @minimumAnki 2.1.45
		 * @minimumAnkiConnect 22.2.19.0
		 * @see {@link https://git.sr.ht/~foosoft/anki-connect/tree/22.2.19.0/item/plugin/__init__.py#L1218}
		 */
		relearnCards: this.build('relearnCards'),
		/**
		 * Set Due Date. Turns cards into review cards if they are new, and makes
		 * them due on a certain date.
		 *
		 * - 0 = today
		 * - 1! = tomorrow + change interval to 1
		 * - 3-7 = random choice of 3-7 days
		 *
		 * Missing card IDs are ignored, except in AnkiConnect 26.10.11.0 through
		 * 26.11.19.0, which return an error.
		 *
		 * @minimumAnki 23.10.0
		 * @minimumAnkiConnect 25.2.24.0
		 * @see {@link https://git.sr.ht/~foosoft/anki-connect/tree/25.2.24.0/item/plugin/__init__.py#L1662}
		 */
		setDueDate: this.build('setDueDate'),
		/**
		 * Sets ease factor of cards by card ID; returns `true` if successful (all
		 * cards existed) or `false` otherwise.
		 *
		 * @minimumAnki 2.1.15
		 * @minimumAnkiConnect 22.2.19.0
		 * @see {@link https://git.sr.ht/~foosoft/anki-connect/tree/22.2.19.0/item/plugin/__init__.py#L821}
		 */
		setEaseFactors: this.build('setEaseFactors'),
		/**
		 * Sets specific value of a single card. Given the risk of wreaking havoc in
		 * the database when changing some of the values of a card, some of the keys
		 * require the argument “warning_check” set to True. This can be used to set
		 * a card’s flag, change it’s ease factor, change the review order in a
		 * filtered deck and change the column “data” (not currently used by anki
		 * apparently), and many other values. A list of values and explanation of
		 * their respective utility can be found at [AnkiDroid’s
		 * wiki](https://github.com/ankidroid/Anki-Android/wiki/Database-Structure).
		 *
		 * Returns `false` if the arguments are malformed or a protected key is used
		 * without `warning_check`, `[true]` on success, or `[[false, message]]` if
		 * Anki rejected the update.
		 *
		 * @minimumAnki 2.1.45
		 * @minimumAnkiConnect 22.4.26.0
		 * @see {@link https://git.sr.ht/~foosoft/anki-connect/tree/22.4.26.0/item/plugin/__init__.py#L846}
		 */
		setSpecificValueOfCard: this.build('setSpecificValueOfCard'),
		/**
		 * Suspend cards by card ID; returns `true` if successful (at least one card
		 * wasn’t already suspended) or `false` otherwise.
		 *
		 * @minimumAnki 2.1.15
		 * @minimumAnkiConnect 22.2.19.0
		 * @see {@link https://git.sr.ht/~foosoft/anki-connect/tree/22.2.19.0/item/plugin/__init__.py#L853}
		 */
		suspend: this.build('suspend'),
		/**
		 * Check if card is suspended by its ID. Returns `true` if suspended,
		 * `false` otherwise.
		 *
		 * @minimumAnki 2.1.15
		 * @minimumAnkiConnect 22.2.19.0
		 * @see {@link https://git.sr.ht/~foosoft/anki-connect/tree/22.2.19.0/item/plugin/__init__.py#L878}
		 */
		suspended: this.build('suspended'),
		/**
		 * Unsuspend cards by card ID. The upstream documentation describes a
		 * boolean result, but every AnkiConnect release returns `null` except
		 * 26.10.11.0 through 26.10.11.4, which return `true`.
		 *
		 * @minimumAnki 2.1.15
		 * @minimumAnkiConnect 22.2.19.0
		 * @see {@link https://git.sr.ht/~foosoft/anki-connect/tree/22.2.19.0/item/plugin/__init__.py#L873}
		 */
		unsuspend: this.build('unsuspend'),
	}
	/**
	 * **Deck Actions**
	 *
	 * [Documentation](https://git.sr.ht/~foosoft/anki-connect/tree/26.11.22.0/item/API_LEGACY.md#deck-actions)
	 */
	public readonly deck = {
		/**
		 * Moves cards with the given IDs to a different deck, creating the deck if
		 * it doesn’t exist yet.
		 *
		 * Missing card IDs are ignored, except in AnkiConnect 26.10.11.0 through
		 * 26.11.19.0, which return an error after moving the other cards.
		 *
		 * @minimumAnki 2.1.15
		 * @minimumAnkiConnect 22.2.19.0
		 * @see {@link https://git.sr.ht/~foosoft/anki-connect/tree/22.2.19.0/item/plugin/__init__.py#L515}
		 */
		changeDeck: this.build('changeDeck'),
		/**
		 * Creates a new configuration group with the given name, cloning from the
		 * group with the given ID, or from the default group if this is
		 * unspecified. Returns the ID of the new configuration group, or `false` if
		 * the specified group to clone from does not exist.
		 *
		 * @minimumAnki 2.1.24
		 * @minimumAnkiConnect 22.2.19.0
		 * @see {@link https://git.sr.ht/~foosoft/anki-connect/tree/22.2.19.0/item/plugin/__init__.py#L593}
		 */
		cloneDeckConfigId: this.build('cloneDeckConfigId'),
		/**
		 * Create a new empty deck. Will not overwrite a deck that exists with the
		 * same name.
		 *
		 * On Anki 2.1.15, AnkiConnect 22.2.19.0 supports it, but 26.11.22.0 fails.
		 *
		 * @minimumAnki 2.1.20
		 * @minimumAnkiConnect 22.2.19.0
		 * @see {@link https://git.sr.ht/~foosoft/anki-connect/tree/22.2.19.0/item/plugin/__init__.py#L504}
		 */
		createDeck: this.build('createDeck'),
		/**
		 * Returns the name of an existing deck by its numeric ID. Releases before
		 * 26.10.11.0 return the Default deck's name for an unknown ID; later
		 * releases raise an error.
		 *
		 * @minimumAnki 2.1.15
		 * @minimumAnkiConnect 22.2.19.0
		 * @see {@link https://git.sr.ht/~foosoft/anki-connect/tree/22.2.19.0/item/plugin/__init__.py#L1120}
		 */
		deckNameFromId: this.build('deckNameFromId'),
		/**
		 * Gets the complete list of deck names for the current user.
		 *
		 * On Anki 2.1.15, AnkiConnect 22.2.19.0 supports it, but 26.11.22.0 fails.
		 *
		 * @minimumAnki 2.1.20
		 * @minimumAnkiConnect 22.2.19.0
		 * @see {@link https://git.sr.ht/~foosoft/anki-connect/tree/22.2.19.0/item/plugin/__init__.py#L476}
		 */
		deckNames: this.build('deckNames'),
		/**
		 * Gets the complete list of deck names and their respective IDs for the
		 * current user.
		 *
		 * On Anki 2.1.15, AnkiConnect 22.2.19.0 supports it, but 26.11.22.0 fails.
		 *
		 * @minimumAnki 2.1.20
		 * @minimumAnkiConnect 22.2.19.0
		 * @see {@link https://git.sr.ht/~foosoft/anki-connect/tree/22.2.19.0/item/plugin/__init__.py#L481}
		 */
		deckNamesAndIds: this.build('deckNamesAndIds'),
		/**
		 * Deletes decks with the given names. The argument `cardsToo` must be
		 * specified and set to `true`.
		 *
		 * @minimumAnki 2.1.45
		 * @minimumAnkiConnect 22.4.26.0
		 * @see {@link https://git.sr.ht/~foosoft/anki-connect/tree/22.4.26.0/item/plugin/__init__.py#L532}
		 */
		deleteDecks: this.build('deleteDecks'),
		/**
		 * Gets the configuration group object for the given deck. Releases before
		 * 26.10.11.0 return a filtered deck's own object, with `dyn: 1`; later
		 * releases raise an `int() argument must be a string, a bytes-like object
		 * or a real number, not 'NoneType'` error for filtered decks.
		 *
		 * On Anki 2.1.25 and 2.1.26, AnkiConnect 22.2.19.0 supports it, while
		 * 26.11.22.0 returns the configuration without `dyn`.
		 *
		 * @minimumAnki 2.1.28
		 * @minimumAnkiConnect 22.2.19.0
		 * @see {@link https://git.sr.ht/~foosoft/anki-connect/tree/22.2.19.0/item/plugin/__init__.py#L545}
		 */
		getDeckConfig: this.build('getDeckConfig'),
		/**
		 * Accepts an array of card IDs and returns an object with each deck name as
		 * a key, and its value an array of the given cards which belong to it.
		 *
		 * @minimumAnki 2.1.15
		 * @minimumAnkiConnect 22.2.19.0
		 * @see {@link https://git.sr.ht/~foosoft/anki-connect/tree/22.2.19.0/item/plugin/__init__.py#L490}
		 */
		getDecks: this.build('getDecks'),
		/**
		 * Gets statistics such as total cards and cards due for the given decks.
		 *
		 * `name` is the deck's last name component. Due counts include subdecks,
		 * while `total_in_deck` counts only the deck's own cards. AnkiConnect
		 * 26.10.11.0 through 26.10.14.0 instead return the requested name and
		 * include subdecks in `total_in_deck`. Unknown decks are created.
		 *
		 * @minimumAnki 2.1.47
		 * @minimumAnkiConnect 22.7.14.0
		 * @see {@link https://git.sr.ht/~foosoft/anki-connect/tree/22.7.14.0/item/plugin/__init__.py#L637}
		 */
		getDeckStats: this.build('getDeckStats'),
		/**
		 * Removes the configuration group with the given ID, returning `true` if
		 * successful, or `false` if attempting to remove either the default
		 * configuration group (ID = 1) or a configuration group that does not
		 * exist.
		 *
		 * @minimumAnki 2.1.24
		 * @minimumAnkiConnect 22.2.19.0
		 * @see {@link https://git.sr.ht/~foosoft/anki-connect/tree/22.2.19.0/item/plugin/__init__.py#L604}
		 */
		removeDeckConfigId: this.build('removeDeckConfigId'),
		/**
		 * Saves the given configuration group, returning `true` on success or
		 * `false` if the ID of the configuration group is invalid (such as when it
		 * does not exist).
		 *
		 * From AnkiConnect 26.11.15.0, obsolete `new.separate`, `rev.fuzz`,
		 * `rev.minSpace`, and the third `new.ints` entry are accepted and ignored
		 * again; 26.10.11.0 through 26.10.14.0 return `false` for those changes.
		 *
		 * On Anki 2.1.24 through 2.1.26, AnkiConnect 22.2.19.0 supports it. With
		 * 26.11.22.0 there, saved configurations read back from `getDeckConfig`
		 * without `dyn`.
		 *
		 * @minimumAnki 2.1.28
		 * @minimumAnkiConnect 22.2.19.0
		 * @see {@link https://git.sr.ht/~foosoft/anki-connect/tree/22.2.19.0/item/plugin/__init__.py#L555}
		 */
		saveDeckConfig: this.build('saveDeckConfig'),
		/**
		 * Changes the configuration group for the given decks to the one with the
		 * given ID. Returns `true` on success or `false` if the given configuration
		 * group or any of the given decks do not exist.
		 *
		 * @minimumAnki 2.1.24
		 * @minimumAnkiConnect 22.2.19.0
		 * @see {@link https://git.sr.ht/~foosoft/anki-connect/tree/22.2.19.0/item/plugin/__init__.py#L572}
		 */
		setDeckConfigId: this.build('setDeckConfigId'),
	}
	/**
	 * **Graphical Actions**
	 *
	 * [Documentation](https://git.sr.ht/~foosoft/anki-connect/tree/26.11.22.0/item/API_LEGACY.md#graphical-actions)
	 */
	public readonly graphical = {
		/**
		 * Invokes the _Add Cards_ dialog, presets the note using the given deck and
		 * model, with the provided field values and tags. Invoking it multiple
		 * times closes the old window and _reopen the window_ with the new provided
		 * values.
		 *
		 * Audio, video, and picture files can be embedded into the fields via the
		 * `audio`, `video`, and `picture` keys, respectively. Refer to the
		 * documentation of `addNote` and `storeMediaFile` for an explanation of
		 * these fields.
		 *
		 * The result is the ID of the note which would be added, if the user chose
		 * to confirm the _Add Cards_ dialogue.
		 *
		 * Omitting `note` opens the dialog without presets.
		 *
		 * Media entries may omit `fields` from 25.11.2.0 on Anki 23.10 or later.
		 *
		 * On Anki 26.08 and later, AnkiConnect 26.10.11.0 through 26.10.13.0 show
		 * the preset `tags` in the dialog but do not save them with the added
		 * note.
		 *
		 * On Anki 2.1.15, AnkiConnect 22.2.19.0 supports it, but 26.11.22.0 fails.
		 *
		 * @minimumAnki 2.1.20
		 * @minimumAnkiConnect 22.2.19.0
		 * @see {@link https://git.sr.ht/~foosoft/anki-connect/tree/22.2.19.0/item/plugin/__init__.py#L1370}
		 */
		guiAddCards: this.build('guiAddCards'),
		/**
		 * Updates the open _Add Cards_ dialog with the given note data. Fields and
		 * tags replace the current values by default; `append: true` concatenates
		 * field text and unions tags. Deck and note type always replace. Audio,
		 * video, and picture files can be embedded via the `audio`, `video`, and
		 * `picture` keys, as in `addNote`.
		 *
		 * Returns `true` once the draft is updated. When the dialog is not open,
		 * the result is `{ error: 'Add Note dialog is not open', code: 1 }` rather
		 * than an error. Changing the note type, or replacing fields, fails with
		 * `Draft contains unsaved edits.` once the open draft already has content.
		 *
		 * @minimumAnki 26.08.0
		 * @minimumAnkiConnect 26.10.11.0
		 * @see {@link https://git.sr.ht/~foosoft/anki-connect/tree/26.10.11.0/item/plugin/__init__.py#L685}
		 */
		guiAddNoteSetData: this.build('guiAddNoteSetData'),
		/**
		 * Answers the current card; returns `true` if succeeded or `false`
		 * otherwise. Note that the answer for the current card must be displayed
		 * before before any answer can be accepted by Anki.
		 *
		 * @minimumAnki 2.1.15
		 * @minimumAnkiConnect 22.2.19.0
		 * @see {@link https://git.sr.ht/~foosoft/anki-connect/tree/22.2.19.0/item/plugin/__init__.py#L1588}
		 */
		guiAnswerCard: this.build('guiAnswerCard'),
		/**
		 * Invokes the _Card Browser_ dialog and searches for a given query. Returns
		 * an array of identifiers of the cards that were found. Query syntax is
		 * [documented here](https://docs.ankiweb.net/searching.html).
		 *
		 * Optionally, the `reorderCards` property can be provided to reorder the
		 * cards shown in the _Card Browser_. This is an array including the `order`
		 * and `columnId` objects. `order` can be either `ascending` or `descending`
		 * while `columnId` can be one of several column identifiers (as documented
		 * in the [Anki source
		 * code](https://github.com/ankitects/anki/blob/main/rslib/src/browser_table.rs)).
		 * The specified column needs to be visible in the _Card Browser_.
		 *
		 * The optional `reorderCards` parameter requires 24.1.21.0.
		 *
		 * @minimumAnki 2.1.15
		 * @minimumAnkiConnect 22.2.19.0
		 * @see {@link https://git.sr.ht/~foosoft/anki-connect/tree/22.2.19.0/item/plugin/__init__.py#L1349}
		 */
		guiBrowse: this.build('guiBrowse'),
		/**
		 * Requests a database check, but returns immediately without waiting for
		 * the check to complete. Therefore, the action will always return `true`
		 * even if errors are detected during the database check.
		 *
		 * On Anki 2.1.15, AnkiConnect 22.2.19.0 supports it, but 26.11.22.0 fails.
		 *
		 * @minimumAnki 2.1.20
		 * @minimumAnkiConnect 22.2.19.0
		 * @see {@link https://git.sr.ht/~foosoft/anki-connect/tree/22.2.19.0/item/plugin/__init__.py#L1637}
		 */
		guiCheckDatabase: this.build('guiCheckDatabase'),
		/**
		 * Returns information about the current card or `null` if not in review
		 * mode.
		 *
		 * @minimumAnki 2.1.15
		 * @minimumAnkiConnect 22.2.19.0
		 * @see {@link https://git.sr.ht/~foosoft/anki-connect/tree/22.2.19.0/item/plugin/__init__.py#L1525}
		 */
		guiCurrentCard: this.build('guiCurrentCard'),
		/**
		 * Opens the _Deck Browser_ dialog.
		 *
		 * On Anki 2.1.15, AnkiConnect 22.2.19.0 supports it, but 26.11.22.0 fails.
		 *
		 * @minimumAnki 2.1.20
		 * @minimumAnkiConnect 22.2.19.0
		 * @see {@link https://git.sr.ht/~foosoft/anki-connect/tree/22.2.19.0/item/plugin/__init__.py#L1616}
		 */
		guiDeckBrowser: this.build('guiDeckBrowser'),
		/**
		 * Opens the _Deck Overview_ dialog for the deck with the given name;
		 * returns `true` if succeeded or `false` otherwise.
		 *
		 * On Anki 2.1.15, AnkiConnect 22.2.19.0 supports it, but 26.11.22.0 fails.
		 *
		 * @minimumAnki 2.1.20
		 * @minimumAnkiConnect 22.2.19.0
		 * @see {@link https://git.sr.ht/~foosoft/anki-connect/tree/22.2.19.0/item/plugin/__init__.py#L1603}
		 */
		guiDeckOverview: this.build('guiDeckOverview'),
		/**
		 * Starts review for the deck with the given name; returns `true` if
		 * succeeded or `false` otherwise.
		 *
		 * AnkiConnect 25.11.9.0 and earlier break on Anki 23.10 and later: they
		 * return `true` and Anki enters review on the expected card, but the
		 * reviewer never finishes loading. On Anki 23.10 through 26.05, only
		 * AnkiConnect 26.11.22.0 and later support it; Anki 26.08 and later need
		 * AnkiConnect 26.10.11.0 or later.
		 *
		 * @minimumAnki 2.1.15
		 * @minimumAnkiConnect 22.2.19.0
		 * @see {@link https://git.sr.ht/~foosoft/anki-connect/tree/22.2.19.0/item/plugin/__init__.py#L1621}
		 */
		guiDeckReview: this.build('guiDeckReview'),
		/**
		 * Opens the _Edit_ dialog with a note corresponding to given note ID. The
		 * dialog is similar to the _Edit Current_ dialog, but:
		 *
		 * - Has a Preview button to preview the cards for the note
		 * - Has a Browse button to open the browser with these cards
		 * - Has Previous/Back buttons to navigate the history of the dialog
		 * - Has no bar with the Close button
		 *
		 * Older combinations break: AnkiConnect releases before 24.1.1.0 fail on
		 * Anki 23.10 and later, and releases before 26.10.11.0 fail on Anki 26.08
		 * and later.
		 *
		 * From AnkiConnect 26.11.22.0, the dialog's card preview closes when its
		 * note is deleted elsewhere, including through the API.
		 *
		 * @minimumAnki 26.08.0
		 * @minimumAnkiConnect 26.10.11.0
		 * @see {@link https://git.sr.ht/~foosoft/anki-connect/tree/26.10.11.0/item/plugin/__init__.py#L669}
		 */
		guiEditNote: this.build('guiEditNote'),
		/**
		 * Schedules a request to gracefully close Anki. This operation is
		 * asynchronous, so it will return immediately and won’t wait until the Anki
		 * process actually terminates.
		 *
		 * @minimumAnki 2.1.15
		 * @minimumAnkiConnect 22.2.19.0
		 * @see {@link https://git.sr.ht/~foosoft/anki-connect/tree/22.2.19.0/item/plugin/__init__.py#L1630}
		 */
		guiExitAnki: this.build('guiExitAnki'),
		/**
		 * Invokes the _Import… (Ctrl+Shift+I)_ dialog with an optional file path.
		 * Brings up the dialog for user to review the import. Supports all file
		 * types that Anki supports. Brings open file dialog if no path is provided.
		 * Forward slashes must be used in the path on Windows. Only supported for
		 * Anki 2.1.52+.
		 *
		 * On Anki 2.1.52 through 2.1.66, AnkiConnect 23.10.29.0 through 24.7.25.0
		 * support it, but 26.11.22.0 returns an error that it requires Anki 23.10.
		 *
		 * @minimumAnki 23.10.0
		 * @minimumAnkiConnect 23.10.29.0
		 * @see {@link https://git.sr.ht/~foosoft/anki-connect/tree/23.10.29.0/item/plugin/__init__.py#L1856}
		 */
		guiImportFile: this.build('guiImportFile'),
		/**
		 * Plays any Audio for the current side of the current card; returns true if
		 * succeeded or false otherwise.
		 *
		 * @minimumAnki 23.10.0
		 * @minimumAnkiConnect 25.11.9.0
		 * @see {@link https://git.sr.ht/~foosoft/anki-connect/tree/25.11.9.0/item/plugin/__init__.py#L1986}
		 */
		guiPlayAudio: this.build('guiPlayAudio'),
		/**
		 * Returns whether the GUI reviewer is active.
		 *
		 * On Anki 2.1.15, AnkiConnect 22.2.19.0 supports it, but 26.11.22.0 fails.
		 *
		 * @minimumAnki 2.1.20
		 * @minimumAnkiConnect 22.2.19.0
		 * @see {@link https://git.sr.ht/~foosoft/anki-connect/tree/22.2.19.0/item/plugin/__init__.py#L1520}
		 */
		guiReviewActive: this.build('guiReviewActive'),
		/**
		 * Finds the open instance of the Card Browser dialog and selects a card
		 * given a card identifier. Returns true if the Card Browser is open, false
		 * otherwise.
		 *
		 * A missing card also returns `true`, except in AnkiConnect 26.10.11.0
		 * through 26.11.19.0, which return an error.
		 *
		 * @minimumAnki 23.10.0
		 * @minimumAnkiConnect 25.2.24.0
		 * @see {@link https://git.sr.ht/~foosoft/anki-connect/tree/25.2.24.0/item/plugin/__init__.py#L1817}
		 */
		guiSelectCard: this.build('guiSelectCard'),
		/**
		 * Finds the open instance of the _Card Browser_ dialog and returns an array
		 * of identifiers of the notes that are selected. Returns an empty list if
		 * the browser is not open.
		 *
		 * @minimumAnki 2.1.15
		 * @minimumAnkiConnect 22.2.19.0
		 * @see {@link https://git.sr.ht/~foosoft/anki-connect/tree/22.2.19.0/item/plugin/__init__.py#L1363}
		 */
		guiSelectedNotes: this.build('guiSelectedNotes'),
		/**
		 * A missing card returns `true`, except in AnkiConnect 26.10.11.0 through
		 * 26.11.19.0, which return an error.
		 *
		 * @deprecated Actually selects card IDs. Use `guiSelectCard` instead.'
		 * @minimumAnki 2.1.45
		 * @minimumAnkiConnect 24.1.21.0
		 * @see {@link https://git.sr.ht/~foosoft/anki-connect/tree/24.1.21.0/item/plugin/__init__.py#L1682}
		 */
		guiSelectNote: this.build('guiSelectNote'),
		/**
		 * Shows answer text for the current card; returns `true` if in review mode
		 * or `false` otherwise.
		 *
		 * @minimumAnki 2.1.15
		 * @minimumAnkiConnect 22.2.19.0
		 * @see {@link https://git.sr.ht/~foosoft/anki-connect/tree/22.2.19.0/item/plugin/__init__.py#L1579}
		 */
		guiShowAnswer: this.build('guiShowAnswer'),
		/**
		 * Shows question text for the current card; returns `true` if in review
		 * mode or `false` otherwise.
		 *
		 * @minimumAnki 2.1.15
		 * @minimumAnkiConnect 22.2.19.0
		 * @see {@link https://git.sr.ht/~foosoft/anki-connect/tree/22.2.19.0/item/plugin/__init__.py#L1570}
		 */
		guiShowQuestion: this.build('guiShowQuestion'),
		/**
		 * Starts or resets the `timerStarted` value for the current card. This is
		 * useful for deferring the start time to when it is displayed via the API,
		 * allowing the recorded time taken to answer the card to be more accurate
		 * when calling `guiAnswerCard`.
		 *
		 * On Anki 2.1.15, AnkiConnect 22.2.19.0 supports it, but 26.11.22.0 fails.
		 *
		 * @minimumAnki 2.1.20
		 * @minimumAnkiConnect 22.2.19.0
		 * @see {@link https://git.sr.ht/~foosoft/anki-connect/tree/22.2.19.0/item/plugin/__init__.py#L1557}
		 */
		guiStartCardTimer: this.build('guiStartCardTimer'),
		/**
		 * Undo the last action / card; returns `true` if succeeded or `false`
		 * otherwise.
		 *
		 * @minimumAnki 2.1.45
		 * @minimumAnkiConnect 23.10.29.0
		 * @see {@link https://git.sr.ht/~foosoft/anki-connect/tree/23.10.29.0/item/plugin/__init__.py#L1823}
		 */
		guiUndo: this.build('guiUndo'),
	}
	/**
	 * **Media Actions**
	 *
	 * [Documentation](https://git.sr.ht/~foosoft/anki-connect/tree/26.11.22.0/item/API_LEGACY.md#media-actions)
	 */
	public readonly media = {
		/**
		 * Deletes the specified file inside the media folder.
		 *
		 * On Anki 2.1.15, AnkiConnect 22.2.19.0 supports it, but 26.11.22.0 fails.
		 *
		 * @minimumAnki 2.1.20
		 * @minimumAnkiConnect 22.2.19.0
		 * @see {@link https://git.sr.ht/~foosoft/anki-connect/tree/22.2.19.0/item/plugin/__init__.py#L660}
		 */
		deleteMediaFile: this.build('deleteMediaFile'),
		/**
		 * Gets the full path to the `collection.media` folder of the currently
		 * opened profile.
		 *
		 * @minimumAnki 2.1.45
		 * @minimumAnkiConnect 23.4.11.0
		 * @see {@link https://git.sr.ht/~foosoft/anki-connect/tree/23.4.11.0/item/plugin/__init__.py#L726}
		 */
		getMediaDirPath: this.build('getMediaDirPath'),
		/**
		 * Gets the names of media files matched the pattern. Returning all names by
		 * default.
		 *
		 * On Anki 2.1.15, AnkiConnect 22.2.19.0 supports it, but 26.11.22.0 fails.
		 *
		 * @minimumAnki 2.1.20
		 * @minimumAnkiConnect 22.2.19.0
		 * @see {@link https://git.sr.ht/~foosoft/anki-connect/tree/22.2.19.0/item/plugin/__init__.py#L654}
		 */
		getMediaFilesNames: this.build('getMediaFilesNames'),
		/**
		 * Retrieves the base64-encoded contents of the specified file, returning
		 * `false` if the file does not exist.
		 *
		 * On Anki 2.1.15, AnkiConnect 22.2.19.0 supports it, but 26.11.22.0 fails.
		 *
		 * @minimumAnki 2.1.20
		 * @minimumAnkiConnect 22.2.19.0
		 * @see {@link https://git.sr.ht/~foosoft/anki-connect/tree/22.2.19.0/item/plugin/__init__.py#L640}
		 */
		retrieveMediaFile: this.build('retrieveMediaFile'),
		/**
		 * Stores a file with the specified base64-encoded contents inside the media
		 * folder. Alternatively you can specify a absolute file path, or a url from
		 * where the file shell be downloaded. If more than one of `data`, `path`
		 * and `url` are provided, the `data` field will be used first, then `path`,
		 * and finally `url`. To prevent Anki from removing files not used by any
		 * cards (e.g. for configuration files), prefix the filename with an
		 * underscore. These files are still synchronized to AnkiWeb. Any existing
		 * file with the same name is deleted by default. Set `deleteExisting` to
		 * `false` to prevent that by [letting Anki give the new file a
		 * non-conflicting
		 * name](https://github.com/ankitects/anki/blob/aeba725d3ea9628c73300648f748140db3fdd5ed/rslib/src/media/files.rs#L194).
		 *
		 * Returns the actual filename, or `null` when `skipHash` matches the MD5
		 * hex digest of the incoming data, in which case nothing is stored.
		 *
		 * Includes the optional skipHash and deleteExisting parameters.
		 *
		 * AnkiConnect 26.11.15.0 restores Anki's HTTP client for URL downloads,
		 * including non-ASCII URLs and Anki's user agent. Only HTTP 200 succeeds;
		 * other statuses fail with `URL download failed with return code STATUS`.
		 *
		 * AnkiConnect 26.10.11.0 through 26.11.19.0 reject requests over 16 MiB,
		 * and the client throws `AnkiConnect response status is 413`. Browsers
		 * can't read that response, which lacks CORS headers, so there the client
		 * throws `AnkiConnectUnreachableError` instead. From 26.11.19.1, requests
		 * can be up to 128 MiB, enough for 64 MiB of `data` after base64 encoding.
		 * Releases before 26.10.11.0 have no limit, but read a request 1 KiB at a
		 * time and reparse it after each read, so reading time grows with the
		 * square of its size, and Anki stops responding until it finishes. A 17 MiB
		 * request took 16 seconds on a fast machine and over 30 on slower ones.
		 *
		 * On Anki 2.1.15, AnkiConnect 22.2.19.0 supports it, but 26.11.22.0 fails.
		 *
		 * @minimumAnki 2.1.20
		 * @minimumAnkiConnect 22.2.19.0
		 * @see {@link https://git.sr.ht/~foosoft/anki-connect/tree/22.2.19.0/item/plugin/__init__.py#L614}
		 */
		storeMediaFile: this.build('storeMediaFile') as StoreMediaFileMethod,
	}
	/**
	 * **Miscellaneous Actions**
	 *
	 * [Documentation](https://git.sr.ht/~foosoft/anki-connect/tree/26.11.22.0/item/API_LEGACY.md#miscellaneous-actions)
	 */
	public readonly miscellaneous = {
		/**
		 * Gets information about the AnkiConnect APIs available. The request
		 * supports the following params:
		 *
		 * - `scopes` - An array of scopes to get reflection information about. The
		 *   only currently supported value is `"actions"`.
		 * - `actions` - Either `null` or an array of API method names to check for.
		 *   If the value is `null`, the result will list all of the available API
		 *   actions. If the value is an array of strings, the result will only
		 *   contain actions which were in this array.
		 *
		 * @minimumAnki 2.1.45
		 * @minimumAnkiConnect 22.7.14.0
		 * @see {@link https://git.sr.ht/~foosoft/anki-connect/tree/22.7.14.0/item/plugin/__init__.py#L1646}
		 */
		apiReflect: this.build('apiReflect'),
		/**
		 * Exports a given deck in `.apkg` format. Returns `true` if successful or
		 * `false` otherwise. The optional property `includeSched` (default is
		 * `false`) can be specified to include the cards’ scheduling data.
		 *
		 * On Anki 2.1.15, AnkiConnect 22.2.19.0 supports it, but 26.11.22.0 fails.
		 *
		 * @minimumAnki 2.1.20
		 * @minimumAnkiConnect 22.2.19.0
		 * @see {@link https://git.sr.ht/~foosoft/anki-connect/tree/22.2.19.0/item/plugin/__init__.py#L1664}
		 */
		exportPackage: this.build('exportPackage'),
		/**
		 * Retrieve the active profile.
		 *
		 * @minimumAnki 2.1.50
		 * @minimumAnkiConnect 24.7.25.0
		 * @see {@link https://git.sr.ht/~foosoft/anki-connect/tree/24.7.25.0/item/plugin/__init__.py#L461}
		 */
		getActiveProfile: this.build('getActiveProfile'),
		/**
		 * Retrieve the list of profiles.
		 *
		 * @minimumAnki 2.1.15
		 * @minimumAnkiConnect 22.2.19.0
		 * @see {@link https://git.sr.ht/~foosoft/anki-connect/tree/22.2.19.0/item/plugin/__init__.py#L412}
		 */
		getProfiles: this.build('getProfiles'),
		/**
		 * Imports a file in `.apkg` format into the collection. Returns `true` if
		 * successful or `false` otherwise. Note that the file path is relative to
		 * Anki’s collection.media folder, not to the client.
		 *
		 * @minimumAnki 2.1.15
		 * @minimumAnkiConnect 22.2.19.0
		 * @see {@link https://git.sr.ht/~foosoft/anki-connect/tree/22.2.19.0/item/plugin/__init__.py#L1679}
		 */
		importPackage: this.build('importPackage'),
		/**
		 * Selects the profile specified in request.
		 *
		 * @minimumAnki 2.1.15
		 * @minimumAnkiConnect 22.2.19.0
		 * @see {@link https://git.sr.ht/~foosoft/anki-connect/tree/22.2.19.0/item/plugin/__init__.py#L417}
		 */
		loadProfile: this.build('loadProfile'),
		/**
		 * Performs multiple actions in one request, returning an array with the
		 * response of each action (in the given order).
		 *
		 * Nested actions keep their own minimum versions.
		 *
		 * @minimumAnki 2.1.15
		 * @minimumAnkiConnect 22.2.19.0
		 * @see {@link https://git.sr.ht/~foosoft/anki-connect/tree/22.2.19.0/item/plugin/__init__.py#L450}
		 */
		multi: this.build('multi'),
		/**
		 * Tells `anki` to reload all data from the database.
		 *
		 * On Anki 2.1.15, AnkiConnect 22.2.19.0 supports it, but 26.11.22.0 fails.
		 *
		 * @minimumAnki 2.1.20
		 * @minimumAnkiConnect 22.2.19.0
		 * @see {@link https://git.sr.ht/~foosoft/anki-connect/tree/22.2.19.0/item/plugin/__init__.py#L1235}
		 */
		reloadCollection: this.build('reloadCollection'),
		/**
		 * Requests permission to use the API exposed by this plugin. This method
		 * does not require the API key, and is the only one that accepts requests
		 * from any origin; the other methods only accept requests from trusted
		 * origins, which are listed under `webCorsOriginList` in the add-on config.
		 * `localhost` is trusted by default.
		 *
		 * Calling this method from an untrusted origin will display a popup in Anki
		 * asking the user whether they want to allow your origin to use the API;
		 * calls from trusted origins will return the result without displaying the
		 * popup. When denying permission, the user may also choose to ignore
		 * further permission requests from that origin. These origins end up in the
		 * `ignoreOriginList`, editable via the add-on config.
		 *
		 * The result always contains the `permission` field, which in turn contains
		 * either the string `granted` or `denied`, corresponding to whether your
		 * origin is trusted. If your origin is trusted, the fields `requireApikey`
		 * (true if required) and `version` will also be returned.
		 *
		 * This should be the first call you make to make sure that your application
		 * and AnkiConnect are able to communicate properly with each other. New
		 * versions of AnkiConnect are backwards compatible; as long as you are
		 * using actions which are available in the reported AnkiConnect version or
		 * earlier, everything should work fine.
		 *
		 * @minimumAnki 2.1.15
		 * @minimumAnkiConnect 22.2.19.0
		 * @see {@link https://git.sr.ht/~foosoft/anki-connect/tree/22.2.19.0/item/plugin/__init__.py#L362}
		 */
		requestPermission: this.build('requestPermission'),
		/**
		 * Synchronizes the local Anki collections with AnkiWeb.
		 *
		 * Returns once the sync finishes, except in AnkiConnect 26.10.11.0 through
		 * 26.11.19.0, where a call outside `multi` returns as soon as the sync
		 * starts.
		 *
		 * @minimumAnki 2.1.45
		 * @minimumAnkiConnect 22.2.19.0
		 * @see {@link https://git.sr.ht/~foosoft/anki-connect/tree/22.2.19.0/item/plugin/__init__.py#L445}
		 */
		sync: this.build('sync'),
		/**
		 * Gets the version of the API exposed by this plugin. Currently versions
		 * `1` through `6` are defined.
		 *
		 * @minimumAnki 2.1.15
		 * @minimumAnkiConnect 22.2.19.0
		 * @see {@link https://git.sr.ht/~foosoft/anki-connect/tree/22.2.19.0/item/plugin/__init__.py#L358}
		 */
		version: this.build('version'),
	}
	/**
	 * **Model Actions**
	 *
	 * [Documentation](https://git.sr.ht/~foosoft/anki-connect/tree/26.11.22.0/item/API_LEGACY.md#model-actions)
	 */
	public readonly model = {
		/**
		 * Creates a new model to be used in Anki. User must provide the
		 * `modelName`, `inOrderFields` and `cardTemplates` to be used in the model.
		 * There are optional fields `css` and `isCloze`. If not specified, `css`
		 * will use the default Anki css and `isCloze` will be equal to `false`. If
		 * `isCloze` is `true` then model will be created as Cloze.
		 *
		 * Optionally the `Name` field can be provided for each entry of
		 * `cardTemplates`. By default the card names will be `Card 1`, `Card 2`,
		 * and so on.
		 *
		 * Includes the full Anki 23.10 model, field, and template schema.
		 *
		 * Anki's default LaTeX header and footer are used, except in AnkiConnect
		 * 26.10.11.0 through 26.10.14.0, which leave them empty.
		 *
		 * From AnkiConnect 26.11.19.0, field or template names that Anki treats as
		 * repeats, such as `Front` and `front`, return an error. Earlier releases
		 * save the repeat with a `+` suffix.
		 *
		 * @minimumAnki 23.10.0
		 * @minimumAnkiConnect 22.4.26.0
		 * @see {@link https://git.sr.ht/~foosoft/anki-connect/tree/22.4.26.0/item/plugin/__init__.py#L974}
		 * @see {@link https://github.com/ankitects/anki/blob/23.10/rslib/src/notetype/schema11.rs}
		 */
		createModel: this.build('createModel'),
		/**
		 * Find and replace string in existing model by model name. Customize to
		 * replace in front, back or css by setting to `true`/`false`.
		 *
		 * @minimumAnki 2.1.45
		 * @minimumAnkiConnect 22.4.26.0
		 * @see {@link https://git.sr.ht/~foosoft/anki-connect/tree/22.4.26.0/item/plugin/__init__.py#L1132}
		 */
		findAndReplaceInModels: this.build('findAndReplaceInModels'),
		/**
		 * Gets a list of models for the provided model IDs from the current user.
		 *
		 * Includes the full Anki 23.10 model, field, and template schema.
		 *
		 * @minimumAnki 23.10.0
		 * @minimumAnkiConnect 24.1.21.0
		 * @see {@link https://git.sr.ht/~foosoft/anki-connect/tree/24.1.21.0/item/plugin/__init__.py#L1094}
		 * @see {@link https://github.com/ankitects/anki/blob/23.10/rslib/src/notetype/schema11.rs}
		 */
		findModelsById: this.build('findModelsById'),
		/**
		 * Gets a list of models for the provided model names from the current user.
		 *
		 * Includes the full Anki 23.10 model, field, and template schema.
		 *
		 * @minimumAnki 23.10.0
		 * @minimumAnkiConnect 24.1.21.0
		 * @see {@link https://git.sr.ht/~foosoft/anki-connect/tree/24.1.21.0/item/plugin/__init__.py#L1105}
		 * @see {@link https://github.com/ankitects/anki/blob/23.10/rslib/src/notetype/schema11.rs}
		 */
		findModelsByName: this.build('findModelsByName'),
		/**
		 * Creates a new field within a given model.
		 *
		 * Optionally, the `index` value can be provided, which works exactly the
		 * same as the index in `modelFieldReposition`. By default, the field is
		 * added to the end of the field list.
		 *
		 * From AnkiConnect 26.11.19.0, a name that Anki treats as a repeat of an
		 * existing field, such as `front` or `Front ` beside `Front`, returns an
		 * error. Earlier releases add the field as `front+`.
		 *
		 * From AnkiConnect 26.10.11.0, this returns an error while an open editor
		 * shows a note of the model.
		 *
		 * @minimumAnki 2.1.45
		 * @minimumAnkiConnect 22.9.18.0
		 * @see {@link https://git.sr.ht/~foosoft/anki-connect/tree/22.9.18.0/item/plugin/__init__.py#L1223}
		 */
		modelFieldAdd: this.build('modelFieldAdd'),
		/**
		 * Gets the complete list of field descriptions (the text seen in the gui
		 * editor when a field is empty) for the provided model name.
		 *
		 * Includes field descriptions, which Anki introduced in 2.1.50.
		 *
		 * @minimumAnki 2.1.50
		 * @minimumAnkiConnect 23.2.5.0
		 * @see {@link https://git.sr.ht/~foosoft/anki-connect/tree/23.2.5.0/item/plugin/__init__.py#L1094}
		 */
		modelFieldDescriptions: this.build('modelFieldDescriptions'),
		/**
		 * Gets the complete list of fonts along with their font sizes.
		 *
		 * @minimumAnki 2.1.45
		 * @minimumAnkiConnect 23.2.5.0
		 * @see {@link https://git.sr.ht/~foosoft/anki-connect/tree/23.2.5.0/item/plugin/__init__.py#L1107}
		 */
		modelFieldFonts: this.build('modelFieldFonts'),
		/**
		 * Gets the complete list of field names for the provided model name.
		 *
		 * On Anki 2.1.15, AnkiConnect 22.2.19.0 supports it, but 26.11.22.0 fails.
		 *
		 * @minimumAnki 2.1.20
		 * @minimumAnkiConnect 22.2.19.0
		 * @see {@link https://git.sr.ht/~foosoft/anki-connect/tree/22.2.19.0/item/plugin/__init__.py#L995}
		 */
		modelFieldNames: this.build('modelFieldNames'),
		/**
		 * Deletes a field within a given model.
		 *
		 * From AnkiConnect 26.10.11.0, this returns an error while an open editor
		 * shows a note of the model.
		 *
		 * @minimumAnki 2.1.45
		 * @minimumAnkiConnect 22.9.18.0
		 * @see {@link https://git.sr.ht/~foosoft/anki-connect/tree/22.9.18.0/item/plugin/__init__.py#L1245}
		 */
		modelFieldRemove: this.build('modelFieldRemove'),
		/**
		 * Rename the field name of a given model.
		 *
		 * From AnkiConnect 26.11.19.0, a new name that Anki treats as a repeat of
		 * another field's name, such as `front` beside `Front`, returns an error.
		 * Earlier releases save it as `front+`.
		 *
		 * From AnkiConnect 26.10.11.0, this returns an error while an open editor
		 * shows a note of the model.
		 *
		 * @minimumAnki 2.1.45
		 * @minimumAnkiConnect 22.9.18.0
		 * @see {@link https://git.sr.ht/~foosoft/anki-connect/tree/22.9.18.0/item/plugin/__init__.py#L1189}
		 */
		modelFieldRename: this.build('modelFieldRename'),
		/**
		 * Reposition the field within the field list of a given model.
		 *
		 * The value of `index` starts at 0. For example, an `index` of `0` puts the
		 * field in the first position, and an `index` of `2` puts the field in the
		 * third position.
		 *
		 * An index past the end moves the field last, except in AnkiConnect
		 * 26.10.11.0 through 26.10.14.0, which reject it.
		 *
		 * From AnkiConnect 26.10.11.0, this returns an error while an open editor
		 * shows a note of the model.
		 *
		 * @minimumAnki 2.1.45
		 * @minimumAnkiConnect 22.9.18.0
		 * @see {@link https://git.sr.ht/~foosoft/anki-connect/tree/22.9.18.0/item/plugin/__init__.py#L1206}
		 */
		modelFieldReposition: this.build('modelFieldReposition'),
		/**
		 * Sets the description (the text seen in the gui editor when a field is
		 * empty) for a field within a given model.
		 *
		 * Older versions of Anki (2.1.49 and below) do not have field descriptions.
		 * In that case, this will return with `false`.
		 *
		 * @minimumAnki 2.1.50
		 * @minimumAnkiConnect 23.2.5.0
		 * @see {@link https://git.sr.ht/~foosoft/anki-connect/tree/23.2.5.0/item/plugin/__init__.py#L1319}
		 */
		modelFieldSetDescription: this.build('modelFieldSetDescription'),
		/**
		 * Sets the font for a field within a given model.
		 *
		 * @minimumAnki 2.1.45
		 * @minimumAnkiConnect 23.2.5.0
		 * @see {@link https://git.sr.ht/~foosoft/anki-connect/tree/23.2.5.0/item/plugin/__init__.py#L1291}
		 */
		modelFieldSetFont: this.build('modelFieldSetFont'),
		/**
		 * Sets the font size for a field within a given model.
		 *
		 * @minimumAnki 2.1.45
		 * @minimumAnkiConnect 23.2.5.0
		 * @see {@link https://git.sr.ht/~foosoft/anki-connect/tree/23.2.5.0/item/plugin/__init__.py#L1305}
		 */
		modelFieldSetFontSize: this.build('modelFieldSetFontSize'),
		/**
		 * Returns an object indicating the fields on the question and answer side
		 * of each card template for the given model name. The question side is
		 * given first in each array.
		 *
		 * On Anki 2.1.15, AnkiConnect 22.2.19.0 supports it, but 26.11.22.0 fails.
		 *
		 * @minimumAnki 2.1.20
		 * @minimumAnkiConnect 22.2.19.0
		 * @see {@link https://git.sr.ht/~foosoft/anki-connect/tree/22.2.19.0/item/plugin/__init__.py#L1004}
		 */
		modelFieldsOnTemplates: this.build('modelFieldsOnTemplates'),
		/**
		 * Returns the name of an existing note type by its numeric ID.
		 *
		 * @minimumAnki 2.1.15
		 * @minimumAnkiConnect 22.2.19.0
		 * @see {@link https://git.sr.ht/~foosoft/anki-connect/tree/22.2.19.0/item/plugin/__init__.py#L986}
		 */
		modelNameFromId: this.build('modelNameFromId'),
		/**
		 * Gets the complete list of model names for the current user.
		 *
		 * On Anki 2.1.15, AnkiConnect 22.2.19.0 supports it, but 26.11.22.0 fails.
		 *
		 * @minimumAnki 2.1.20
		 * @minimumAnkiConnect 22.2.19.0
		 * @see {@link https://git.sr.ht/~foosoft/anki-connect/tree/22.2.19.0/item/plugin/__init__.py#L928}
		 */
		modelNames: this.build('modelNames'),
		/**
		 * Gets the complete list of model names and their corresponding IDs for the
		 * current user.
		 *
		 * On Anki 2.1.15, AnkiConnect 22.2.19.0 supports it, but 26.11.22.0 fails.
		 *
		 * @minimumAnki 2.1.20
		 * @minimumAnkiConnect 22.2.19.0
		 * @see {@link https://git.sr.ht/~foosoft/anki-connect/tree/22.2.19.0/item/plugin/__init__.py#L977}
		 */
		modelNamesAndIds: this.build('modelNamesAndIds'),
		/**
		 * Gets the CSS styling for the provided model by name.
		 *
		 * On Anki 2.1.15, AnkiConnect 22.2.19.0 supports it, but 26.11.22.0 fails.
		 *
		 * @minimumAnki 2.1.20
		 * @minimumAnkiConnect 22.2.19.0
		 * @see {@link https://git.sr.ht/~foosoft/anki-connect/tree/22.2.19.0/item/plugin/__init__.py#L1048}
		 */
		modelStyling: this.build('modelStyling'),
		/**
		 * Adds a template to an existing model by name. If you want to update an
		 * existing template, use `updateModelTemplates`.
		 *
		 * From AnkiConnect 26.11.19.0, a name that differs from an existing
		 * template's only in case, such as `card 1` beside `Card 1`, returns an
		 * error. Earlier releases add the template as `card 1+`.
		 *
		 * @minimumAnki 2.1.45
		 * @minimumAnkiConnect 23.10.29.0
		 * @see {@link https://git.sr.ht/~foosoft/anki-connect/tree/23.10.29.0/item/plugin/__init__.py#L1297}
		 */
		modelTemplateAdd: this.build('modelTemplateAdd'),
		/**
		 * Removes a template from an existing model.
		 *
		 * @minimumAnki 2.1.45
		 * @minimumAnkiConnect 23.10.29.0
		 * @see {@link https://git.sr.ht/~foosoft/anki-connect/tree/23.10.29.0/item/plugin/__init__.py#L1321}
		 */
		modelTemplateRemove: this.build('modelTemplateRemove'),
		/**
		 * Renames a template in an existing model.
		 *
		 * From AnkiConnect 26.11.19.0, a new name that differs from another
		 * template's only in case returns an error. Earlier releases save it with a
		 * `+` suffix.
		 *
		 * @minimumAnki 2.1.45
		 * @minimumAnkiConnect 23.10.29.0
		 * @see {@link https://git.sr.ht/~foosoft/anki-connect/tree/23.10.29.0/item/plugin/__init__.py#L1277}
		 */
		modelTemplateRename: this.build('modelTemplateRename'),
		/**
		 * Repositions a template in an existing model.
		 *
		 * `index` starts at 0. An index past the end moves the template last,
		 * except in AnkiConnect 26.10.11.0 through 26.10.14.0, which reject it.
		 *
		 * @minimumAnki 2.1.45
		 * @minimumAnkiConnect 23.10.29.0
		 * @see {@link https://git.sr.ht/~foosoft/anki-connect/tree/23.10.29.0/item/plugin/__init__.py#L1287}
		 */
		modelTemplateReposition: this.build('modelTemplateReposition'),
		/**
		 * Returns an object indicating the template content for each card connected
		 * to the provided model by name.
		 *
		 * The value of `index` starts at 0. For example, an `index` of `0` puts the
		 * template in the first position, and an `index` of `2` puts the template
		 * in the third position.
		 *
		 * On Anki 2.1.15, AnkiConnect 22.2.19.0 supports it, but 26.11.22.0 fails.
		 *
		 * @minimumAnki 2.1.20
		 * @minimumAnkiConnect 22.2.19.0
		 * @see {@link https://git.sr.ht/~foosoft/anki-connect/tree/22.2.19.0/item/plugin/__init__.py#L1035}
		 */
		modelTemplates: this.build('modelTemplates'),
		/**
		 * Modify the CSS styling of an existing model by name.
		 *
		 * On Anki 2.1.15, AnkiConnect 22.2.19.0 supports it, but 26.11.22.0 fails.
		 *
		 * @minimumAnki 2.1.20
		 * @minimumAnkiConnect 22.2.19.0
		 * @see {@link https://git.sr.ht/~foosoft/anki-connect/tree/22.2.19.0/item/plugin/__init__.py#L1079}
		 */
		updateModelStyling: this.build('updateModelStyling'),
		/**
		 * Modify the templates of an existing model by name. Only specifies cards
		 * and specified sides will be modified. If an existing card or side is not
		 * included in the request, it will be left unchanged.
		 *
		 * On Anki 2.1.15, AnkiConnect 22.2.19.0 supports it, but 26.11.22.0 fails.
		 *
		 * @minimumAnki 2.1.20
		 * @minimumAnkiConnect 22.2.19.0
		 * @see {@link https://git.sr.ht/~foosoft/anki-connect/tree/22.2.19.0/item/plugin/__init__.py#L1057}
		 */
		updateModelTemplates: this.build('updateModelTemplates'),
	}

	/**
	 * **Note Actions**
	 *
	 * [Documentation](https://git.sr.ht/~foosoft/anki-connect/tree/26.11.22.0/item/API_LEGACY.md#note-actions)
	 */
	public readonly note = {
		/**
		 * Creates a note using the given deck and model, with the provided field
		 * values and tags. Returns the identifier of the created note created on
		 * success, and `null` on failure.
		 *
		 * AnkiConnect can download audio, video, and picture files and embed them
		 * in newly created notes. The corresponding `audio`, `video`, and `picture`
		 * note members are optional and can be omitted. If you choose to include
		 * any of them, they should contain a single object or an array of objects
		 * with the mandatory `filename` field and one of `data`, `path` or `url`.
		 * Refer to the documentation of `storeMediaFile` for an explanation of
		 * these fields. The `skipHash` field can be optionally provided to skip the
		 * inclusion of files with an MD5 hash that matches the provided value. This
		 * is useful for avoiding the saving of error pages and stub files. The
		 * `fields` member is a list of field names to which the inserted media
		 * should be appended to. It can be omitted if this isn't required. The
		 * `allowDuplicate` member inside `options` group can be set to true to
		 * enable adding duplicate cards. Normally duplicate cards can not be added
		 * and trigger exception.
		 *
		 * The `duplicateScope` member inside `options` can be used to specify the
		 * scope for which duplicates are checked. A value of `"deck"` will only
		 * check for duplicates in the target deck; any other value will check the
		 * entire collection.
		 *
		 * The `duplicateScopeOptions` object can be used to specify some additional
		 * settings:
		 *
		 * - `duplicateScopeOptions.deckName` will specify which deck to use for
		 *   checking duplicates in. If undefined or `null`, the target deck will be
		 *   used. A nonexistent named deck allows duplicates without creating it,
		 *   except in 26.10.11.0 through 26.10.14.0, which reject it.
		 * - `duplicateScopeOptions.checkChildren` will change whether or not
		 *   duplicate cards are checked in child decks. The default value is
		 *   `false`.
		 * - `duplicateScopeOptions.checkAllModels` specifies whether duplicate
		 *   checks are performed across all note types. The default value is
		 *   `false`.
		 *
		 * Deck-scoped and `checkAllModels` checks skip Anki's cloze validation, so
		 * they accept a cloze note without a deletion, except in AnkiConnect
		 * 26.10.11.0 through 26.11.19.0, which reject it.
		 *
		 * Media entries may omit `fields` from 25.11.2.0 on Anki 23.10 or later.
		 *
		 * On Anki 2.1.15, AnkiConnect 22.2.19.0 supports it, but 26.11.22.0 fails.
		 *
		 * @minimumAnki 2.1.20
		 * @minimumAnkiConnect 22.2.19.0
		 * @see {@link https://git.sr.ht/~foosoft/anki-connect/tree/22.2.19.0/item/plugin/__init__.py#L668}
		 */
		addNote: this.build('addNote'),
		/**
		 * Creates multiple notes using the given deck and model, with the provided
		 * field values and tags. Returns an array of identifiers of the created
		 * notes. In the event of any errors, all errors are gathered and returned.
		 *
		 * Please see the documentation for `addNote` for an explanation of objects
		 * in the `notes` array.
		 *
		 * Media entries may omit `fields` from 25.11.2.0 on Anki 23.10 or later.
		 *
		 * On Anki 2.1.15, AnkiConnect 22.2.19.0 supports it, but 26.11.22.0 fails.
		 *
		 * @minimumAnki 2.1.20
		 * @minimumAnkiConnect 22.2.19.0
		 * @see {@link https://git.sr.ht/~foosoft/anki-connect/tree/22.2.19.0/item/plugin/__init__.py#L1643}
		 */
		addNotes: this.build('addNotes'),
		/**
		 * Adds tags to notes by note ID. Set `add` to `false` to remove them
		 * instead.
		 *
		 * `tags` takes a space-separated string, or an array of tags from
		 * 26.10.11.0.
		 *
		 * While the _Card Browser_, _Edit Current_, or `guiEditNote` editor shows
		 * one of the notes, AnkiConnect 26.10.11.0 through 26.11.19.1 return an
		 * error, and 26.11.22.0 saves the editor's pending input first and then
		 * reloads the note. Earlier releases can silently lose the change:
		 * 25.11.9.0 drops tags added right after an `updateNoteFields` call on a
		 * note shown in the _Card Browser_.
		 *
		 * @minimumAnki 2.1.15
		 * @minimumAnkiConnect 22.2.19.0
		 * @see {@link https://git.sr.ht/~foosoft/anki-connect/tree/22.2.19.0/item/plugin/__init__.py#L762}
		 */
		addTags: this.build('addTags'),
		/**
		 * Accepts an object which defines parameters for a candidate note (see
		 * `addNote`) and returns a boolean indicating whether or not the parameters
		 * could be used to create a new note, without downloading or storing its
		 * media.
		 *
		 * Media entries may omit `fields` from 25.11.2.0 on Anki 23.10 or later.
		 *
		 * On Anki 2.1.15, AnkiConnect 22.2.19.0 supports it, but 26.11.22.0 fails.
		 *
		 * @minimumAnki 2.1.20
		 * @minimumAnkiConnect 22.2.19.0
		 * @see {@link https://git.sr.ht/~foosoft/anki-connect/tree/22.2.19.0/item/plugin/__init__.py#L730}
		 */
		canAddNote: this.build('canAddNote'),
		/**
		 * Accepts an array of objects which define parameters for candidate notes
		 * (see `addNote`) and returns an array of booleans indicating whether or
		 * not the parameters at the corresponding index could be used to create a
		 * new note.
		 *
		 * Media entries may omit `fields` from 25.11.2.0 on Anki 23.10 or later.
		 *
		 * On Anki 2.1.15, AnkiConnect 22.2.19.0 supports it, but 26.11.22.0 fails.
		 *
		 * @minimumAnki 2.1.20
		 * @minimumAnkiConnect 22.2.19.0
		 * @see {@link https://git.sr.ht/~foosoft/anki-connect/tree/22.2.19.0/item/plugin/__init__.py#L1655}
		 */
		canAddNotes: this.build('canAddNotes'),
		/**
		 * Accepts an array of objects which define parameters for candidate notes
		 * (see `addNote`) and returns an array of objects with fields `canAdd` and
		 * `error`.
		 *
		 * - `canAdd` indicates whether or not the parameters at the corresponding
		 *   index could be used to create a new note.
		 * - `error` contains an explanation of why a note cannot be added.
		 *
		 * Media entries may omit `fields` from 25.11.2.0 on Anki 23.10 or later.
		 *
		 * @minimumAnki 2.1.50
		 * @minimumAnkiConnect 24.2.26.0
		 * @see {@link https://git.sr.ht/~foosoft/anki-connect/tree/24.2.26.0/item/plugin/__init__.py#L1974}
		 */
		canAddNotesWithErrorDetail: this.build('canAddNotesWithErrorDetail'),
		/**
		 * Accepts an object which defines parameters for a candidate note (see
		 * `addNote`) and returns an object with fields `canAdd` and `error`.
		 *
		 * - `canAdd` indicates whether or not the parameters could be used to
		 *   create a new note.
		 * - `error` contains an explanation of why the note cannot be added.
		 *
		 * Media entries may omit `fields` from 25.11.2.0 on Anki 23.10 or later.
		 *
		 * @minimumAnki 2.1.50
		 * @minimumAnkiConnect 24.2.26.0
		 * @see {@link https://git.sr.ht/~foosoft/anki-connect/tree/24.2.26.0/item/plugin/__init__.py#L792}
		 */
		canAddNoteWithErrorDetail: this.build('canAddNoteWithErrorDetail'),
		/**
		 * Clears all the unused tags in the notes for the current user.
		 *
		 * On Anki 2.1.15, AnkiConnect 22.2.19.0 supports it, but 26.11.22.0 fails.
		 *
		 * @minimumAnki 2.1.20
		 * @minimumAnkiConnect 22.2.19.0
		 * @see {@link https://git.sr.ht/~foosoft/anki-connect/tree/22.2.19.0/item/plugin/__init__.py#L779}
		 */
		clearUnusedTags: this.build('clearUnusedTags'),
		/**
		 * Deletes notes with the given ids. If a note has several cards associated
		 * with it, all associated cards will be deleted.
		 *
		 * While the _Card Browser_, _Edit Current_, or `guiEditNote` editor shows
		 * one of the notes, AnkiConnect 26.10.11.0 through 26.11.19.1 return an
		 * error. 26.11.22.0 saves the editor's pending input first, but Anki's
		 * experimental web editor, from 26.08, must still be closed.
		 *
		 * On Anki 2.1.15, AnkiConnect 22.2.19.0 supports it, but 26.11.22.0 fails.
		 *
		 * @minimumAnki 2.1.20
		 * @minimumAnkiConnect 22.2.19.0
		 * @see {@link https://git.sr.ht/~foosoft/anki-connect/tree/22.2.19.0/item/plugin/__init__.py#L1328}
		 */
		deleteNotes: this.build('deleteNotes'),
		/**
		 * Returns an array of note IDs for a given query. Query syntax is
		 * [documented here](https://docs.ankiweb.net/searching.html).
		 *
		 * @minimumAnki 2.1.15
		 * @minimumAnkiConnect 22.2.19.0
		 * @see {@link https://git.sr.ht/~foosoft/anki-connect/tree/22.2.19.0/item/plugin/__init__.py#L1129}
		 */
		findNotes: this.build('findNotes'),
		/**
		 * Get a note's tags by note ID.
		 *
		 * @minimumAnki 2.1.45
		 * @minimumAnkiConnect 23.4.11.0
		 * @see {@link https://git.sr.ht/~foosoft/anki-connect/tree/23.4.11.0/item/plugin/__init__.py#L849}
		 */
		getNoteTags: this.build('getNoteTags'),
		/**
		 * Gets the complete list of tags for the current user.
		 *
		 * On Anki 2.1.15, AnkiConnect 22.2.19.0 supports it, but 26.11.22.0 fails.
		 *
		 * @minimumAnki 2.1.20
		 * @minimumAnkiConnect 22.2.19.0
		 * @see {@link https://git.sr.ht/~foosoft/anki-connect/tree/22.2.19.0/item/plugin/__init__.py#L774}
		 */
		getTags: this.build('getTags'),
		/**
		 * Returns a list of objects containing for each note ID the note fields,
		 * tags, note type, modification time, the cards belonging to the note and
		 * the profile where the note was created. Accepts either a list of note IDs
		 * or a search `query`.
		 *
		 * Later releases added the `query` parameter (25.2.24.0) and the `mod` and
		 * `profile` response fields (24.7.25.0).
		 *
		 * Includes the empty object returned for unknown note IDs; earlier releases
		 * fail there on Anki 2.1.55 and later.
		 *
		 * @minimumAnki 2.1.45
		 * @minimumAnkiConnect 23.2.5.0
		 * @see {@link https://git.sr.ht/~foosoft/anki-connect/tree/23.2.5.0/item/plugin/__init__.py#L1487}
		 */
		notesInfo: this.build('notesInfo'),
		/**
		 * Returns a list of objects containing for each note ID the modification
		 * time.
		 *
		 * @minimumAnki 2.1.50
		 * @minimumAnkiConnect 24.7.25.0
		 * @see {@link https://git.sr.ht/~foosoft/anki-connect/tree/24.7.25.0/item/plugin/__init__.py#L1719}
		 */
		notesModTime: this.build('notesModTime'),
		/**
		 * **Warning: Despite its name, AnkiConnect 25.11.9.0 and earlier delete
		 * every unused note type instead of empty notes.**
		 *
		 * Removes all the empty notes for the current user.
		 *
		 * 26.10.11.0 through 26.11.19.0 reject this action with the error `Use
		 * notes.findEmpty with explicit criteria, then notes.delete.`, and
		 * 26.11.19.1 and later accept it without deleting anything.
		 *
		 * @minimumAnki 2.1.15
		 * @minimumAnkiConnect 22.2.19.0
		 * @maximumAnkiConnect 25.11.9.0
		 * @see {@link https://git.sr.ht/~foosoft/anki-connect/tree/22.2.19.0/item/plugin/__init__.py#L1336}
		 */
		removeEmptyNotes: this.build('removeEmptyNotes'),
		/**
		 * Remove tags from notes by note ID.
		 *
		 * `tags` takes a space-separated string, or an array of tags from
		 * 26.10.11.0.
		 *
		 * While the _Card Browser_, _Edit Current_, or `guiEditNote` editor shows
		 * one of the notes, AnkiConnect 26.10.11.0 through 26.11.19.1 return an
		 * error, and 26.11.22.0 saves the editor's pending input first and then
		 * reloads the note.
		 *
		 * @minimumAnki 2.1.15
		 * @minimumAnkiConnect 22.2.19.0
		 * @see {@link https://git.sr.ht/~foosoft/anki-connect/tree/22.2.19.0/item/plugin/__init__.py#L769}
		 */
		removeTags: this.build('removeTags'),
		/**
		 * Replace tags in notes by note ID.
		 *
		 * While the _Card Browser_, _Edit Current_, or `guiEditNote` editor shows
		 * one of the notes, AnkiConnect 26.10.11.0 through 26.11.19.1 return an
		 * error, and 26.11.22.0 saves the editor's pending input first and then
		 * reloads the note.
		 *
		 * @minimumAnki 2.1.15
		 * @minimumAnkiConnect 22.2.19.0
		 * @see {@link https://git.sr.ht/~foosoft/anki-connect/tree/22.2.19.0/item/plugin/__init__.py#L784}
		 */
		replaceTags: this.build('replaceTags'),
		/**
		 * Replace tags in all the notes for the current user.
		 *
		 * While the _Card Browser_, _Edit Current_, or `guiEditNote` editor shows
		 * any note, AnkiConnect 26.10.11.0 through 26.11.19.1 return an error, and
		 * 26.11.22.0 saves the editor's pending input first and then reloads the
		 * note.
		 *
		 * @minimumAnki 2.1.15
		 * @minimumAnkiConnect 22.2.19.0
		 * @see {@link https://git.sr.ht/~foosoft/anki-connect/tree/22.2.19.0/item/plugin/__init__.py#L804}
		 */
		replaceTagsInAllNotes: this.build('replaceTagsInAllNotes'),
		/**
		 * Modify the fields and/or tags of an existing note. In other words,
		 * combines `updateNoteFields` and `updateNoteTags`. Please see their
		 * documentation for an explanation of all properties.
		 *
		 * Either `fields` or `tags` property can be omitted without affecting the
		 * other. Thus valid requests to `updateNoteFields` also work with
		 * `updateNote`. The note must have the `fields` property in order to update
		 * the optional audio, video, or picture objects.
		 *
		 * If neither `fields` nor `tags` are provided, the method will fail. Fields
		 * are updated first and are not rolled back if updating tags fails. Tags
		 * are not updated if updating fields fails.
		 *
		 * > [!WARNING] Before AnkiConnect 26.10.11.0, you must not be viewing the
		 * > note that you are updating on your Anki browser, otherwise the fields
		 * > will not update. See [this
		 * > issue](https://github.com/FooSoft/anki-connect/issues/82) for further
		 * > details.
		 *
		 * While the _Card Browser_, _Edit Current_, or `guiEditNote` editor shows
		 * the note, AnkiConnect 26.10.11.0 through 26.11.19.1 return an error, and
		 * 26.11.22.0 saves the editor's pending input first and then reloads the
		 * note.
		 *
		 * Media entries may omit `fields` from 25.11.2.0 on Anki 23.10 or later.
		 *
		 * Media entries can target note fields that `fields` leaves out, but
		 * AnkiConnect 26.10.11.0 through 26.10.13.0 store the file without adding
		 * it to those fields. Field names match case-insensitively from 26.10.14.0;
		 * earlier releases ignore names whose case differs.
		 *
		 * @minimumAnki 2.1.45
		 * @minimumAnkiConnect 23.4.11.0
		 * @see {@link https://git.sr.ht/~foosoft/anki-connect/tree/23.4.11.0/item/plugin/__init__.py#L823}
		 */
		updateNote: this.build('updateNote'),
		/**
		 * Modify the fields of an existing note. You can also include audio, video,
		 * or picture files which will be added to the note with an optional
		 * `audio`, `video`, or `picture` property. Please see the documentation for
		 * `addNote` for an explanation of objects in the `audio`, `video`, or
		 * `picture` array.
		 *
		 * > [!WARNING] Before AnkiConnect 26.10.11.0, you must not be viewing the
		 * > note that you are updating on your Anki browser, otherwise the fields
		 * > will not update. See [this
		 * > issue](https://github.com/FooSoft/anki-connect/issues/82) for further
		 * > details.
		 *
		 * While the _Card Browser_, _Edit Current_, or `guiEditNote` editor shows
		 * the note, AnkiConnect 26.10.11.0 through 26.11.19.1 return an error, and
		 * 26.11.22.0 saves the editor's pending input first and then reloads the
		 * note.
		 *
		 * Media entries may omit `fields` from 25.11.2.0 on Anki 23.10 or later.
		 *
		 * Media entries can target note fields that `fields` leaves out, but
		 * AnkiConnect 26.10.11.0 through 26.10.13.0 store the file without adding
		 * it to those fields. Field names match case-insensitively from 26.10.14.0;
		 * earlier releases ignore names whose case differs.
		 *
		 * @minimumAnki 2.1.15
		 * @minimumAnkiConnect 22.2.19.0
		 * @see {@link https://git.sr.ht/~foosoft/anki-connect/tree/22.2.19.0/item/plugin/__init__.py#L738}
		 */
		updateNoteFields: this.build('updateNoteFields'),
		/**
		 * Update the model, fields, and tags of an existing note. This allows you
		 * to change the note's model, update its fields with new content, and set
		 * new tags.
		 *
		 * Omitted or null `tags` clears the note's tags. AnkiConnect 26.10.11.0
		 * through 26.10.14.0 preserve tags when omitted. Pass the existing tags
		 * explicitly to preserve them across releases. Explicit null requires
		 * AnkiConnect 26.10.14.0.
		 *
		 * When the note's only card template has no namesake in the new model,
		 * AnkiConnect 26.10.11.0 through 26.10.12.2 replace the card and lose its
		 * review history; later releases keep the card.
		 *
		 * While the _Card Browser_, _Edit Current_, or `guiEditNote` editor shows
		 * the note, AnkiConnect 26.10.11.0 through 26.11.19.1 return an error.
		 * 26.11.22.0 saves the editor's pending input first and then reloads the
		 * note, but Anki's experimental web editor, from 26.08, must still be
		 * closed.
		 *
		 * @minimumAnki 2.1.50
		 * @minimumAnkiConnect 24.6.17.0
		 * @see {@link https://git.sr.ht/~foosoft/anki-connect/tree/24.6.17.0/item/plugin/__init__.py#L839}
		 */
		updateNoteModel: this.build('updateNoteModel'),
		/**
		 * Set a note's tags by note ID. Old tags will be removed.
		 *
		 * While the _Card Browser_, _Edit Current_, or `guiEditNote` editor shows
		 * the note, AnkiConnect 26.10.11.0 through 26.11.19.1 return an error, and
		 * 26.11.22.0 saves the editor's pending input first and then reloads the
		 * note.
		 *
		 * @minimumAnki 2.1.45
		 * @minimumAnkiConnect 23.4.11.0
		 * @see {@link https://git.sr.ht/~foosoft/anki-connect/tree/23.4.11.0/item/plugin/__init__.py#L836}
		 */
		updateNoteTags: this.build('updateNoteTags'),
	}

	/**
	 * **Statistic Actions**
	 *
	 * [Documentation](https://git.sr.ht/~foosoft/anki-connect/tree/26.11.22.0/item/API_LEGACY.md#statistic-actions)
	 */
	public readonly statistic = {
		/**
		 * Requests all card reviews for a specified deck after a certain time.
		 * `startID` is the latest unix time not included in the result. Returns a
		 * list of 9-tuples `(reviewTime, cardID, usn, buttonPressed, newInterval,
		 * previousInterval, newFactor, reviewDuration, reviewType)`.
		 *
		 * @minimumAnki 2.1.15
		 * @minimumAnkiConnect 22.2.19.0
		 * @see {@link https://git.sr.ht/~foosoft/anki-connect/tree/22.2.19.0/item/plugin/__init__.py#L1226}
		 */
		cardReviews: this.build('cardReviews'),
		/**
		 * Gets the collection statistics report.
		 *
		 * On Anki 2.1.15, AnkiConnect 22.2.19.0 supports it, but 26.11.22.0 fails.
		 *
		 * @minimumAnki 2.1.20
		 * @minimumAnkiConnect 22.2.19.0
		 * @see {@link https://git.sr.ht/~foosoft/anki-connect/tree/22.2.19.0/item/plugin/__init__.py#L465}
		 */
		getCollectionStatsHTML: this.build('getCollectionStatsHTML'),
		/**
		 * Returns the unix time of the latest review for the given deck. 0 if no
		 * review has ever been made for the deck.
		 *
		 * On Anki 2.1.15, AnkiConnect 22.2.19.0 supports it, but 26.11.22.0 fails.
		 *
		 * @minimumAnki 2.1.20
		 * @minimumAnkiConnect 22.2.19.0
		 * @see {@link https://git.sr.ht/~foosoft/anki-connect/tree/22.2.19.0/item/plugin/__init__.py#L1240}
		 */
		getLatestReviewID: this.build('getLatestReviewID'),
		/**
		 * Gets the number of cards reviewed as a list of pairs of (`dateString`,
		 * `number`).
		 *
		 * @minimumAnki 2.1.15
		 * @minimumAnkiConnect 22.2.19.0
		 * @see {@link https://git.sr.ht/~foosoft/anki-connect/tree/22.2.19.0/item/plugin/__init__.py#L459}
		 */
		getNumCardsReviewedByDay: this.build('getNumCardsReviewedByDay'),
		/**
		 * Gets the count of cards that have been reviewed in the current day. (With
		 * day start time as configured by user in Anki).
		 *
		 * @minimumAnki 2.1.15
		 * @minimumAnkiConnect 22.2.19.0
		 * @see {@link https://git.sr.ht/~foosoft/anki-connect/tree/22.2.19.0/item/plugin/__init__.py#L455}
		 */
		getNumCardsReviewedToday: this.build('getNumCardsReviewedToday'),
		/**
		 * Requests all card reviews for each card ID. Returns a dictionary mapping
		 * each card ID to a list of dictionaries of the format:
		 *
		 * ```ts
		 * {
		 *    "id": reviewTime,
		 *    "usn": usn,
		 *    "ease": buttonPressed,
		 *    "ivl": newInterval,
		 *    "lastIvl": previousInterval,
		 *    "factor": newFactor,
		 *    "time": reviewDuration,
		 *    "type": reviewType,
		 * }
		 * ```
		 *
		 * The reason why these key values are used instead of the more descriptive
		 * counterparts is because these are the exact key values used in Anki's
		 * database.
		 *
		 * @minimumAnki 2.1.45
		 * @minimumAnkiConnect 23.2.5.0
		 * @see {@link https://git.sr.ht/~foosoft/anki-connect/tree/23.2.5.0/item/plugin/__init__.py#L1450}
		 */
		getReviewsOfCards: this.build('getReviewsOfCards'),
		/**
		 * Inserts the given reviews into the database. Required format: list of
		 * 9-tuples `(reviewTime, cardID, usn, buttonPressed, newInterval,
		 * previousInterval, newFactor, reviewDuration, reviewType)`.
		 *
		 * @minimumAnki 2.1.15
		 * @minimumAnkiConnect 22.2.19.0
		 * @see {@link https://git.sr.ht/~foosoft/anki-connect/tree/22.2.19.0/item/plugin/__init__.py#L1287}
		 */
		insertReviews: this.build('insertReviews'),
	}

	private readonly autoLaunch: 'immediately' | boolean

	private readonly fetchAdapter: YankiFetchAdapter

	private readonly host: string

	private readonly key: string | undefined

	private readonly port: number

	private readonly version: AnkiConnectVersion

	constructor(options?: Partial<YankiConnectOptions>) {
		this.host = options?.host ?? defaultYankiConnectOptions.host
		this.port = options?.port ?? defaultYankiConnectOptions.port
		this.version = options?.version ?? defaultYankiConnectOptions.version
		this.key = options?.key ?? defaultYankiConnectOptions.key
		this.autoLaunch = options?.autoLaunch ?? defaultYankiConnectOptions.autoLaunch

		if (defaultYankiConnectOptions.fetchAdapter === undefined) {
			// Just type issues with the default object
			throw new Error('A fetch implementation is required')
		}

		this.fetchAdapter = options?.fetchAdapter ?? defaultYankiConnectOptions.fetchAdapter

		if ((PLATFORM !== 'mac' || ENVIRONMENT !== 'node') && this.autoLaunch !== false) {
			console.warn('The autoLaunch option is only supported in a Node environment on macOS')
			this.autoLaunch = false
		}

		// eslint-disable-next-line ts/no-unnecessary-condition
		if (this.version !== 6) {
			throw new Error('YankiConnect currently only supports AnkiConnect API version 6')
		}

		if (this.autoLaunch === 'immediately') {
			void launchAnkiApp()
		}
	}

	/**
	 * Directly invoke the Anki Connect API.
	 *
	 * [Documentation](https://git.sr.ht/~foosoft/anki-connect/tree/26.11.22.0/item/API_LEGACY.md)
	 *
	 * Primarily for internal use, since the client provides a more convenient
	 * methods on its class, e.g. instead of:
	 *
	 * ```ts
	 * const client = new AnkiConnectClient()
	 * const response = await client.invoke('version')
	 * ```
	 *
	 * You can use:
	 *
	 * ```ts
	 * const client = new AnkiConnectClient()
	 * const result = await client.miscellaneous.version()
	 * ```
	 *
	 * @throws {AnkiConnectUnreachableError} If AnkiConnect can't be reached,
	 *   after any auto-launch attempts.
	 */
	public async invoke<T extends ActionsWithoutParams>(action: T): Promise<ResponseForAction<T>>
	public async invoke<T extends ActionsWithParams>(
		action: T,
		params: ParamsForAction<T>,
	): Promise<ResponseForAction<T>>
	public async invoke<T extends Actions>(
		action: T,
		params?: T extends ActionsWithParams ? ParamsForAction<T> : undefined,
	): Promise<ResponseForAction<T>> {
		// Each pass is one request; auto-launch retries with `continue`
		for (;;) {
			let response: Awaited<ReturnType<YankiFetchAdapter>>
			try {
				response = await this.fetchAdapter(`${this.host}:${this.port}`, {
					body: JSON.stringify({
						action,
						...(this.key !== undefined && { key: this.key }),
						params,
						version: this.version,
					}),
					headers: {
						'Access-Control-Allow-Origin': '*', // Not all servers honor this
						'Content-Type': 'application/json',
					},
					method: 'POST',
					// TODO how necessary is this?
					// Ensure CORS mode is enabled
					mode: 'cors',
				})
			} catch (error) {
				if (await this.waitForAutoLaunch()) {
					continue
				}

				throw new AnkiConnectUnreachableError(error)
			}

			// Reachable, but launching the app won't fix these
			if (response === undefined) {
				throw new Error('AnkiConnect response is undefined')
			}

			if (response.status !== 200) {
				throw new Error(`AnkiConnect response status is ${response.status}`)
			}

			const responseJson = (await response.json()) as ResponseForAction<T>

			// Anki is open but still starting up, or no profile is loaded yet
			if (
				responseJson.error === 'collection is not available' &&
				(await this.waitForAutoLaunch())
			) {
				continue
			}

			if (!('error' in responseJson)) {
				throw new Error('response is missing required error field')
			}

			if (!('result' in responseJson)) {
				throw new Error('response is missing required result field')
			}

			return responseJson
		}
	}

	/**
	 * Factory for creating convenience functions for each action. Overload for
	 * actions with / without params
	 *
	 * Note that the generated function returns the response's Result field! Any
	 * errors, even from Anki, will throw.
	 */
	private build<T extends ActionsWithoutParams>(action: T): () => Promise<ResultForAction<T>>
	// Single point of contact with the Anki Connect API.
	private build<T extends ActionsWithParams>(
		action: T,
	): (params: ParamsForAction<T>) => Promise<ResultForAction<T>>
	private build<T extends Actions>(
		action: T,
	): (params?: ParamsForAction<T>) => Promise<ResultForAction<T>>
	// Implementation, have to lie about the action type
	private build<T extends ActionsWithParams>(
		action: T,
	): (params?: ParamsForAction<T>) => Promise<ResultForAction<T>> {
		return async (params?: ParamsForAction<T>) => {
			// Bang is a type appeasement...

			const response = await this.invoke<T>(action, params!)
			if (response.error !== null) {
				throw new Error(response.error)
			}

			return response.result as ResultForAction<T>
		}
	}

	/**
	 * If auto-launch is enabled, tries to launch Anki and then pauses before the
	 * caller retries its request.
	 *
	 * @returns `false` if the caller should stop retrying, because auto-launch is
	 *   disabled or the launcher has given up.
	 */
	private async waitForAutoLaunch(): Promise<boolean> {
		if (this.autoLaunch === false) {
			return false
		}

		console.warn(`Can't connect to Anki app, retrying with auto-launch...`)

		// Internally throttled
		if (!(await launchAnkiApp())) {
			return false
		}

		await new Promise((resolve) => {
			setTimeout(resolve, 500)
		})

		return true
	}
}

// --------------------------

// Everything but the return params type seems to work...
// private groupFactory<U extends Requests>(...actions: ActionsForRequests<U>[]): Record<ActionsForRequests<U>, (params?: ParamsForAction<ActionsForRequests<U>>) => Promise<ResponseForAction<ActionsForRequests<U>>>>{
// 	return actions.reduce((accumulator, action) => {
// 		accumulator[action] = this.convenienceFunctionFactory(action)
// 		return accumulator
// 	}, {} as Record<ActionsForRequests<U>, (params?: ParamsForAction<ActionsForRequests<U>>) => Promise<ResponseForAction<ActionsForRequests<U>>>>)
// }

// public decksTest = this.groupFactory<DeckRequests>('deckNames', 'changeDeck', 'cloneDeckConfigId', 'createDeck', 'deckNamesAndIds', 'deleteDecks')

// --------------------------
