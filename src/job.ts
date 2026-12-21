import type { DateTime } from 'luxon';
import { assertExclusiveTimeZoneAndUtcOffset, CronError } from './errors';
import { CronTime } from './time';
import {
	CronCallback,
	CronContext,
	CronJobParams,
	CronOnCompleteCallback,
	CronOnCompleteCommand,
	WithOnComplete
} from './types/cron.types';

export class CronJob<OC extends CronOnCompleteCommand | null = null, C = null> {
	cronTime: CronTime;
	unrefTimeout = false;
	lastExecution: Date | null = null;
	runOnce = false;
	context: CronContext<C>;
	onComplete?: WithOnComplete<OC> extends true
		? CronOnCompleteCallback
		: undefined;
	waitForCompletion = false;
	errorHandler?: CronJobParams<OC, C>['errorHandler'];
	name?: string; // optional job name for identification
	threshold = 250; // default threshold in ms

	private _isActive = false;
	private _isCallbackRunning = false;
	private _timeout?: NodeJS.Timeout;
	private _callbacks: CronCallback<C, WithOnComplete<OC>>[] = [];

	get isActive() {
		return this._isActive;
	}

	get isCallbackRunning() {
		return this._isCallbackRunning;
	}

	constructor(
		cronTime: CronJobParams<OC, C>['cronTime'],
		onTick: CronJobParams<OC, C>['onTick'],
		onComplete?: CronJobParams<OC, C>['onComplete'],
		start?: CronJobParams<OC, C>['start'],
		timeZone?: CronJobParams<OC, C>['timeZone'],
		context?: CronJobParams<OC, C>['context'],
		runOnInit?: CronJobParams<OC, C>['runOnInit'],
		utcOffset?: null,
		unrefTimeout?: CronJobParams<OC, C>['unrefTimeout'],
		waitForCompletion?: CronJobParams<OC, C>['waitForCompletion'],
		errorHandler?: CronJobParams<OC, C>['errorHandler'],
		name?: CronJobParams<OC, C>['name'],
		threshold?: CronJobParams<OC, C>['threshold'],
		usedFrom?: CronJobParams<OC, C>['usedFrom']
	);
	constructor(
		cronTime: CronJobParams<OC, C>['cronTime'],
		onTick: CronJobParams<OC, C>['onTick'],
		onComplete?: CronJobParams<OC, C>['onComplete'],
		start?: CronJobParams<OC, C>['start'],
		timeZone?: null,
		context?: CronJobParams<OC, C>['context'],
		runOnInit?: CronJobParams<OC, C>['runOnInit'],
		utcOffset?: CronJobParams<OC, C>['utcOffset'],
		unrefTimeout?: CronJobParams<OC, C>['unrefTimeout'],
		waitForCompletion?: CronJobParams<OC, C>['waitForCompletion'],
		errorHandler?: CronJobParams<OC, C>['errorHandler'],
		name?: CronJobParams<OC, C>['name'],
		threshold?: CronJobParams<OC, C>['threshold'],
		usedFrom?: CronJobParams<OC, C>['usedFrom']
	);
	constructor(
		cronTime: CronJobParams<OC, C>['cronTime'],
		onTick: CronJobParams<OC, C>['onTick'],
		onComplete?: CronJobParams<OC, C>['onComplete'],
		start?: CronJobParams<OC, C>['start'],
		timeZone?: CronJobParams<OC, C>['timeZone'],
		context?: CronJobParams<OC, C>['context'],
		runOnInit?: CronJobParams<OC, C>['runOnInit'],
		utcOffset?: CronJobParams<OC, C>['utcOffset'],
		unrefTimeout?: CronJobParams<OC, C>['unrefTimeout'],
		waitForCompletion?: CronJobParams<OC, C>['waitForCompletion'],
		errorHandler?: CronJobParams<OC, C>['errorHandler'],
		name?: CronJobParams<OC, C>['name'],
		threshold?: CronJobParams<OC, C>['threshold'],
		usedFrom?: CronJobParams<OC, C>['usedFrom']
	) {
		if (!usedFrom) {
			console.warn(
				`[Cron] Warning: The parameterized constructor is deprecated and will be removed in the next major version of Cron (v6).
				\n    Consider updating the instantiation of your CronJob object to use the static 'from' method.
				\n    See https://github.com/kelektiv/node-cron#deprecated-the-parameterized-constructor`
			);
		}

		this.context = (context ?? this) as CronContext<C>;
		this.waitForCompletion = Boolean(waitForCompletion);

		this.errorHandler = errorHandler;

		// runtime check for JS users
		assertExclusiveTimeZoneAndUtcOffset(timeZone, utcOffset);

		// after the exclusive check above, at most one of timeZone or utcOffset
		// is non-null — pass the active one and null for the other.
		this.cronTime =
			timeZone != null
				? new CronTime(cronTime, timeZone, null)
				: new CronTime(cronTime, null, utcOffset ?? null);

		if (unrefTimeout != null) {
			this.unrefTimeout = unrefTimeout;
		}

		if (this.isCronOnCompleteCallback<OC>(onComplete)) {
			this.onComplete = onComplete;
		}

		if (threshold != null) {
			this.threshold = Math.abs(threshold);
		}

		if (name != null) {
			this.name = name;
		}

		if (this.cronTime.realDate) {
			this.runOnce = true;
		}

		this.addCallback(onTick);

		if (runOnInit) {
			this.lastExecution = new Date();
			void this.fireOnTick();
		}

		if (start) this.start();
	}

	static from<OC extends CronOnCompleteCommand | null = null, C = null>(
		params: CronJobParams<OC, C>
	) {
		// runtime check for JS users
		assertExclusiveTimeZoneAndUtcOffset(params.timeZone, params.utcOffset);

		if (params.timeZone != null) {
			return new CronJob<OC, C>(
				params.cronTime,
				params.onTick,
				params.onComplete,
				params.start,
				params.timeZone,
				params.context,
				params.runOnInit,
				params.utcOffset,
				params.unrefTimeout,
				params.waitForCompletion,
				params.errorHandler,
				params.name,
				params.threshold,
				true
			);
		} else if (params.utcOffset != null) {
			return new CronJob<OC, C>(
				params.cronTime,
				params.onTick,
				params.onComplete,
				params.start,
				null,
				params.context,
				params.runOnInit,
				params.utcOffset,
				params.unrefTimeout,
				params.waitForCompletion,
				params.errorHandler,
				params.name,
				params.threshold,
				true
			);
		} else {
			return new CronJob<OC, C>(
				params.cronTime,
				params.onTick,
				params.onComplete,
				params.start,
				params.timeZone,
				params.context,
				params.runOnInit,
				params.utcOffset,
				params.unrefTimeout,
				params.waitForCompletion,
				params.errorHandler,
				params.name,
				params.threshold,
				true
			);
		}
	}

	private isCronOnCompleteCallback<OC>(
		fn: unknown
	): fn is WithOnComplete<OC> extends true
		? CronOnCompleteCallback
		: undefined {
		return typeof fn === 'function';
	}

	addCallback(callback: CronCallback<C, WithOnComplete<OC>>) {
		if (typeof callback === 'function') {
			this._callbacks.push(callback);
		}
	}

	setTime(time: CronTime) {
		if (!(time instanceof CronTime)) {
			throw new CronError('time must be an instance of CronTime.');
		}

		const wasRunning = this._isActive;
		this.stop();

		this.cronTime = time;
		if (time.realDate) this.runOnce = true;

		if (wasRunning) this.start();
	}

	nextDate(): DateTime {
		return this.cronTime.sendAt();
	}

	async fireOnTick() {
		// skip job if previous callback is still running
		if (this.waitForCompletion && this._isCallbackRunning) return;

		this._isCallbackRunning = true;

		// handle errors in synchronous and asynchronous callbacks
		try {
			for (const callback of this._callbacks) {
				const result = callback.call(
					this.context,
					this.onComplete as WithOnComplete<OC> extends true
						? CronOnCompleteCallback
						: never
				);

				if (
					result &&
					typeof result === 'object' &&
					typeof result.then === 'function'
				) {
					if (this.waitForCompletion) {
						await result;
					} else {
						result.catch(error => {
							if (this.errorHandler != null) this.errorHandler(error);
							else console.error('[Cron] error in callback', error);
						});
					}
				}
			}
		} catch (error) {
			if (this.errorHandler != null) this.errorHandler(error);
			else console.error('[Cron] error in callback', error);
		} finally {
			this._isCallbackRunning = false;
		}
	}

	nextDates(i?: number): DateTime[] {
		return this.cronTime.sendAt(i ?? 0);
	}

	start() {
		if (this._isActive) return;
		this._isActive = true;

		const MAXDELAY = 2147483647; // the maximum number of milliseconds setTimeout will wait.
		let timeout = this.cronTime.getTimeout();
		let remaining = 0;
		let startTime: number;

		const setCronTimeout = (t: number) => {
			startTime = Date.now();
			// using Math.max to avoid Node warnings with negative timeouts
			// see https://github.com/kelektiv/node-cron/issues/1000
			this._timeout = setTimeout(callbackWrapper, Math.max(t, 1));
			if (this.unrefTimeout && typeof this._timeout.unref === 'function') {
				this._timeout.unref();
			}
		};

		// the callback wrapper checks if it needs to sleep another period or not
		// and does the real callback logic when it's time.
		const callbackWrapper = () => {
			const diff = startTime + timeout - Date.now();

			if (diff > 0) {
				try {
					let newTimeout = this.cronTime.getTimeout();

					if (newTimeout > diff) {
						newTimeout = diff;
					}

					remaining += newTimeout;
				} catch {
					// a one-time date that has just passed has no next occurrence
					// (see #813): the timer woke up slightly early, so fire now
				}
			}

			// if there is sleep time remaining, calculate how long and go to sleep
			// again. This processing might make us miss the deadline by a few ms
			// times the number of sleep sessions. Given a MAXDELAY of almost a
			// month, this should be no issue.
			if (remaining) {
				if (remaining > MAXDELAY) {
					remaining -= MAXDELAY;
					timeout = MAXDELAY;
				} else {
					timeout = remaining;
					remaining = 0;
				}

				setCronTimeout(timeout);
			} else {
				// we have arrived at the correct point in time.
				this.lastExecution = new Date();

				this._isActive = false;

				// start before calling back so the callbacks have the ability to stop the cron job
				if (!this.runOnce) this.start();

				void this.fireOnTick();
			}
		};

		if (timeout >= 0) {
			// don't try to sleep more than MAXDELAY ms at a time.

			if (timeout > MAXDELAY) {
				remaining = timeout - MAXDELAY;
				timeout = MAXDELAY;
			}

			setCronTimeout(timeout);
		} else {
			// handle negative timeout
			const absoluteTimeout = Math.abs(timeout);

			const message = `[Cron] Missed execution deadline by ${absoluteTimeout}ms for job${this.name ? ` "${this.name}"` : ''} with cron expression '${String(this.cronTime.source)}'`;

			if (absoluteTimeout <= this.threshold) {
				// execute immediately if within threshold
				console.warn(`${message}. Executing immediately.`);

				this.lastExecution = new Date();
				void this.fireOnTick();
			} else {
				// skip job if beyond threshold
				console.warn(
					`${message}. Skipping execution as it exceeds threshold (${this.threshold}ms).`
				);
			}

			timeout = this.cronTime.getTimeout();
			setCronTimeout(timeout);
		}
	}

	lastDate() {
		return this.lastExecution;
	}

	private async _executeOnComplete() {
		if (typeof this.onComplete !== 'function') return;

		try {
			await this.onComplete.call(this.context);
		} catch (error) {
			console.error('[Cron] error in onComplete callback:', error);
		}
	}

	private async _waitForJobCompletion() {
		while (this._isCallbackRunning) {
			await new Promise(resolve => setTimeout(resolve, 100));
		}
	}

	/**
	 * stop the cronjob.
	 */
	stop() {
		if (this._timeout) clearTimeout(this._timeout);
		this._isActive = false;

		if (!this.waitForCompletion) {
			void this._executeOnComplete();
			return;
		}

		return Promise.resolve().then(async () => {
			await this._waitForJobCompletion();
			await this._executeOnComplete();
		});
	}
}
