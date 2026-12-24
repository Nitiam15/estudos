/* gerado a partir de fonte/NN-*.jsx e fonte/fsrs.js */
/* ts-fsrs 5.4.2 (FSRS-6), empacotado sem alterações para uso offline.
 * https://github.com/open-spaced-repetition/ts-fsrs
 * MIT License
 * 
 * Copyright (c) 2026 Open Spaced Repetition
 * 
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 * 
 * The above copyright notice and this permission notice shall be included in all
 * copies or substantial portions of the Software.
 * 
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
 * SOFTWARE.
 */
const FSRSLIB = (() => {
  const fontes = {
  "./abstract_scheduler": function (module, exports, require) {
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.AbstractScheduler = void 0;
const convert_1 = require("./convert");
const error_1 = require("./error");
const help_1 = require("./help");
const models_1 = require("./models");
const strategies_1 = require("./strategies");
const types_1 = require("./strategies/types");
class AbstractScheduler {
    constructor(card, now, algorithm, strategies) {
        this.next = new Map();
        this.elapsed_days = 0;
        this.algorithm = algorithm;
        this.last = convert_1.TypeConvert.card(card);
        this.current = convert_1.TypeConvert.card(card);
        this.review_time = convert_1.TypeConvert.time(now);
        this.strategies = strategies;
        this.init();
    }
    checkGrade(grade) {
        if (!Number.isFinite(grade) || grade < 1 || grade > 4) {
            throw new error_1.FSRSValidationError(`Invalid grade "${grade}",expected 1-4`);
        }
    }
    init() {
        const { state, last_review } = this.current;
        let interval = 0;
        if (state !== models_1.State.New && last_review) {
            interval = (0, help_1.dateDiffInDays)(last_review, this.review_time);
        }
        this.current.last_review = this.review_time;
        this.elapsed_days = interval;
        this.current.elapsed_days = interval;
        this.current.reps += 1;
        let seed_strategy = strategies_1.DefaultInitSeedStrategy;
        if (this.strategies) {
            const custom_strategy = this.strategies.get(types_1.StrategyMode.SEED);
            if (custom_strategy) {
                seed_strategy = custom_strategy;
            }
        }
        this.algorithm.seed = seed_strategy.call(this);
    }
    preview() {
        return {
            [models_1.Rating.Again]: this.review(models_1.Rating.Again),
            [models_1.Rating.Hard]: this.review(models_1.Rating.Hard),
            [models_1.Rating.Good]: this.review(models_1.Rating.Good),
            [models_1.Rating.Easy]: this.review(models_1.Rating.Easy),
            [Symbol.iterator]: this.previewIterator.bind(this),
        };
    }
    *previewIterator() {
        for (const grade of help_1.Grades) {
            yield this.review(grade);
        }
    }
    review(grade) {
        const { state } = this.last;
        let item;
        this.checkGrade(grade);
        switch (state) {
            case models_1.State.New:
                item = this.newState(grade);
                break;
            case models_1.State.Learning:
            case models_1.State.Relearning:
                item = this.learningState(grade);
                break;
            case models_1.State.Review:
                item = this.reviewState(grade);
                break;
        }
        return item;
    }
    buildLog(rating) {
        const { last_review, due, elapsed_days } = this.last;
        return {
            rating: rating,
            state: this.current.state,
            due: last_review || due,
            stability: this.current.stability,
            difficulty: this.current.difficulty,
            elapsed_days: this.elapsed_days,
            last_elapsed_days: elapsed_days,
            scheduled_days: this.current.scheduled_days,
            learning_steps: this.current.learning_steps,
            review: this.review_time,
        };
    }
}
exports.AbstractScheduler = AbstractScheduler;

  },
  "./alea": function (module, exports, require) {
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.alea = alea;
class Alea {
    constructor(seed) {
        const mash = Mash();
        this.c = 1;
        this.s0 = mash(' ');
        this.s1 = mash(' ');
        this.s2 = mash(' ');
        if (seed == null)
            seed = Date.now();
        this.s0 -= mash(seed);
        if (this.s0 < 0)
            this.s0 += 1;
        this.s1 -= mash(seed);
        if (this.s1 < 0)
            this.s1 += 1;
        this.s2 -= mash(seed);
        if (this.s2 < 0)
            this.s2 += 1;
    }
    next() {
        const t = 2091639 * this.s0 + this.c * 2.3283064365386963e-10;
        this.s0 = this.s1;
        this.s1 = this.s2;
        this.c = t | 0;
        this.s2 = t - this.c;
        return this.s2;
    }
    set state(state) {
        this.c = state.c;
        this.s0 = state.s0;
        this.s1 = state.s1;
        this.s2 = state.s2;
    }
    get state() {
        return {
            c: this.c,
            s0: this.s0,
            s1: this.s1,
            s2: this.s2,
        };
    }
}
function Mash() {
    let n = 0xefc8249d;
    return function mash(data) {
        data = String(data);
        for (let i = 0; i < data.length; i++) {
            n += data.charCodeAt(i);
            let h = 0.02519603282416938 * n;
            n = h >>> 0;
            h -= n;
            h *= n;
            n = h >>> 0;
            h -= n;
            n += h * 0x100000000;
        }
        return (n >>> 0) * 2.3283064365386963e-10;
    };
}
function alea(seed) {
    const xg = new Alea(seed);
    const prng = () => xg.next();
    prng.int32 = () => (xg.next() * 0x100000000) | 0;
    prng.double = () => prng() + ((prng() * 0x200000) | 0) * 1.1102230246251565e-16;
    prng.state = () => xg.state;
    prng.importState = (state) => {
        xg.state = state;
        return prng;
    };
    return prng;
}

  },
  "./algorithm": function (module, exports, require) {
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.FSRSAlgorithm = exports.computeDecayFactor = void 0;
exports.forgetting_curve = forgetting_curve;
const alea_1 = require("./alea");
const constant_1 = require("./constant");
const default_1 = require("./default");
const error_1 = require("./error");
const help_1 = require("./help");
const models_1 = require("./models");
const computeDecayFactor = (decayOrParams) => {
    const decay = typeof decayOrParams === 'number' ? -decayOrParams : -decayOrParams[20];
    const factor = Math.exp(Math.pow(decay, -1) * Math.log(0.9)) - 1.0;
    return { decay, factor: (0, help_1.roundTo)(factor, 8) };
};
exports.computeDecayFactor = computeDecayFactor;
function forgetting_curve(decayOrParams, elapsed_days, stability) {
    const { decay, factor } = (0, exports.computeDecayFactor)(decayOrParams);
    return (0, help_1.roundTo)(Math.pow(1 + (factor * elapsed_days) / stability, decay), 8);
}
class FSRSAlgorithm {
    constructor(params) {
        this.prepare_parameters = (params) => {
            const generated = (0, default_1.generatorParameters)(params);
            generated.w = (0, default_1.clipParameters)(Array.from(generated.w), generated.relearning_steps.length, generated.enable_short_term);
            return generated;
        };
        this.param = new Proxy(this.prepare_parameters(params), this.params_handler_proxy());
        this.intervalModifier = this.calculate_interval_modifier(this.param.request_retention);
        this.forgetting_curve = forgetting_curve.bind(this, this.param.w);
    }
    get interval_modifier() {
        return this.intervalModifier;
    }
    set seed(seed) {
        this._seed = seed;
    }
    calculate_interval_modifier(request_retention) {
        if (request_retention <= 0 || request_retention > 1) {
            throw new error_1.FSRSValidationError('Requested retention rate should be in the range (0,1]');
        }
        const { decay, factor } = (0, exports.computeDecayFactor)(this.param.w);
        return (0, help_1.roundTo)((Math.pow(request_retention, 1 / decay) - 1) / factor, 8);
    }
    get parameters() {
        return this.param;
    }
    set parameters(params) {
        this.update_parameters(params);
    }
    params_handler_proxy() {
        const _this = this;
        return {
            set: function (target, prop, value) {
                if (prop === 'request_retention' && Number.isFinite(value)) {
                    _this.intervalModifier = _this.calculate_interval_modifier(Number(value));
                }
                else if (prop === 'w') {
                    value = (0, default_1.migrateParameters)(value, target.relearning_steps.length, target.enable_short_term);
                    value = (0, default_1.clipParameters)(Array.from(value), target.relearning_steps.length, target.enable_short_term);
                    _this.forgetting_curve = forgetting_curve.bind(this, value);
                    _this.intervalModifier = _this.calculate_interval_modifier(Number(target.request_retention));
                }
                Reflect.set(target, prop, value);
                return true;
            },
        };
    }
    update_parameters(params) {
        const _params = this.prepare_parameters(params);
        for (const key in _params) {
            const paramKey = key;
            this.param[paramKey] = _params[paramKey];
        }
    }
    init_stability(g) {
        return Math.max(this.param.w[g - 1], 0.1);
    }
    init_difficulty(g) {
        const w = this.param.w;
        const d = w[4] - Math.exp((g - 1) * w[5]) + 1;
        return (0, help_1.roundTo)(d, 8);
    }
    apply_fuzz(ivl, elapsed_days) {
        if (!this.param.enable_fuzz || ivl < 2.5)
            return Math.round(ivl);
        const generator = (0, alea_1.alea)(this._seed);
        const fuzz_factor = generator();
        const { min_ivl, max_ivl } = (0, help_1.get_fuzz_range)(ivl, elapsed_days, this.param.maximum_interval);
        return Math.floor(fuzz_factor * (max_ivl - min_ivl + 1) + min_ivl);
    }
    next_interval(s, elapsed_days) {
        const newInterval = Math.min(Math.max(1, Math.round(s * this.intervalModifier)), this.param.maximum_interval);
        return this.apply_fuzz(newInterval, elapsed_days);
    }
    linear_damping(delta_d, old_d) {
        return (0, help_1.roundTo)((delta_d * (10 - old_d)) / 9, 8);
    }
    next_difficulty(d, g) {
        const delta_d = -this.param.w[6] * (g - 3);
        const next_d = d + this.linear_damping(delta_d, d);
        return (0, help_1.clamp)(this.mean_reversion(this.init_difficulty(models_1.Rating.Easy), next_d), 1, 10);
    }
    mean_reversion(init, current) {
        const w = this.param.w;
        return (0, help_1.roundTo)(w[7] * init + (1 - w[7]) * current, 8);
    }
    next_recall_stability(d, s, r, g) {
        const w = this.param.w;
        const hard_penalty = models_1.Rating.Hard === g ? w[15] : 1;
        const easy_bound = models_1.Rating.Easy === g ? w[16] : 1;
        return (0, help_1.roundTo)((0, help_1.clamp)(s *
            (1 +
                Math.exp(w[8]) *
                    (11 - d) *
                    Math.pow(s, -w[9]) *
                    (Math.exp((1 - r) * w[10]) - 1) *
                    hard_penalty *
                    easy_bound), constant_1.S_MIN, 36500.0), 8);
    }
    next_forget_stability(d, s, r) {
        const w = this.param.w;
        return (0, help_1.roundTo)((0, help_1.clamp)(w[11] *
            Math.pow(d, -w[12]) *
            (Math.pow(s + 1, w[13]) - 1) *
            Math.exp((1 - r) * w[14]), constant_1.S_MIN, 36500.0), 8);
    }
    next_short_term_stability(s, g) {
        const w = this.param.w;
        const sinc = Math.pow(s, -w[19]) * Math.exp(w[17] * (g - 3 + w[18]));
        const maskedSinc = g >= models_1.Rating.Hard ? Math.max(sinc, 1.0) : sinc;
        return (0, help_1.roundTo)((0, help_1.clamp)(s * maskedSinc, constant_1.S_MIN, 36500.0), 8);
    }
    next_state(memory_state, t, g, r) {
        const { difficulty: d, stability: s } = memory_state ?? {
            difficulty: 0,
            stability: 0,
        };
        if (t < 0) {
            throw new error_1.FSRSValidationError(`Invalid delta_t "${t}"`);
        }
        if (g < 0 || g > 4) {
            throw new error_1.FSRSValidationError(`Invalid grade "${g}"`);
        }
        if (d === 0 && s === 0) {
            return {
                difficulty: (0, help_1.clamp)(this.init_difficulty(g), 1, 10),
                stability: this.init_stability(g),
            };
        }
        if (g === 0) {
            return {
                difficulty: d,
                stability: s,
            };
        }
        if (d < 1 || s < constant_1.S_MIN) {
            throw new error_1.FSRSValidationError(`Invalid memory state { difficulty: ${d}, stability: ${s} }`);
        }
        const w = this.param.w;
        r = typeof r === 'number' ? r : this.forgetting_curve(t, s);
        let new_s;
        if (t === 0 && this.param.enable_short_term) {
            new_s = this.next_short_term_stability(s, g);
        }
        else if (g === 1) {
            const s_after_fail = this.next_forget_stability(d, s, r);
            let [w_17, w_18] = [0, 0];
            if (this.param.enable_short_term) {
                w_17 = w[17];
                w_18 = w[18];
            }
            const next_s_min = s / Math.exp(w_17 * w_18);
            new_s = (0, help_1.clamp)((0, help_1.roundTo)(next_s_min, 8), constant_1.S_MIN, s_after_fail);
        }
        else {
            new_s = this.next_recall_stability(d, s, r, g);
        }
        const new_d = this.next_difficulty(d, g);
        return { difficulty: new_d, stability: new_s };
    }
}
exports.FSRSAlgorithm = FSRSAlgorithm;

  },
  "./constant": function (module, exports, require) {
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.CLAMP_PARAMETERS = exports.W17_W18_Ceiling = exports.default_w = exports.FSRS6_DEFAULT_DECAY = exports.FSRS5_DEFAULT_DECAY = exports.INIT_S_MAX = exports.S_MAX = exports.S_MIN = exports.FSRSVersion = exports.default_relearning_steps = exports.default_learning_steps = exports.default_enable_short_term = exports.default_enable_fuzz = exports.default_maximum_interval = exports.default_request_retention = void 0;
const version = "5.4.2";
exports.default_request_retention = 0.9;
exports.default_maximum_interval = 36500;
exports.default_enable_fuzz = false;
exports.default_enable_short_term = true;
exports.default_learning_steps = Object.freeze([
    '1m',
    '10m',
]);
exports.default_relearning_steps = Object.freeze([
    '10m',
]);
exports.FSRSVersion = `v${version} using FSRS-6.0`;
exports.S_MIN = 0.001;
exports.S_MAX = 36500.0;
exports.INIT_S_MAX = 100.0;
exports.FSRS5_DEFAULT_DECAY = 0.5;
exports.FSRS6_DEFAULT_DECAY = 0.1542;
exports.default_w = Object.freeze([
    0.212,
    1.2931,
    2.3065,
    8.2956,
    6.4133,
    0.8334,
    3.0194,
    0.001,
    1.8722,
    0.1666,
    0.796,
    1.4835,
    0.0614,
    0.2629,
    1.6483,
    0.6014,
    1.8729,
    0.5425,
    0.0912,
    0.0658,
    exports.FSRS6_DEFAULT_DECAY,
]);
exports.W17_W18_Ceiling = 2.0;
const CLAMP_PARAMETERS = (w17_w18_ceiling, enable_short_term = exports.default_enable_short_term) => [
    [exports.S_MIN, exports.INIT_S_MAX],
    [exports.S_MIN, exports.INIT_S_MAX],
    [exports.S_MIN, exports.INIT_S_MAX],
    [exports.S_MIN, exports.INIT_S_MAX],
    [1.0, 10.0],
    [0.001, 4.0],
    [0.001, 4.0],
    [0.001, 0.75],
    [0.0, 4.5],
    [0.0, 0.8],
    [0.001, 3.5],
    [0.001, 5.0],
    [0.001, 0.25],
    [0.001, 0.9],
    [0.0, 4.0],
    [0.0, 1.0],
    [1.0, 6.0],
    [0.0, w17_w18_ceiling],
    [0.0, w17_w18_ceiling],
    [
        enable_short_term ? 0.01 : 0.0,
        0.8,
    ],
    [0.1, 0.8],
];
exports.CLAMP_PARAMETERS = CLAMP_PARAMETERS;

  },
  "./convert": function (module, exports, require) {
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.TypeConvert = void 0;
const error_1 = require("./error");
const models_1 = require("./models");
class TypeConvert {
    static card(card) {
        return {
            ...card,
            state: TypeConvert.state(card.state),
            due: TypeConvert.time(card.due),
            last_review: card.last_review
                ? TypeConvert.time(card.last_review)
                : undefined,
        };
    }
    static rating(value) {
        if (typeof value === 'string') {
            const firstLetter = value.charAt(0).toUpperCase();
            const restOfString = value.slice(1).toLowerCase();
            const ret = models_1.Rating[`${firstLetter}${restOfString}`];
            if (ret === undefined) {
                throw new error_1.FSRSValidationError(`Invalid rating:[${value}]`);
            }
            return ret;
        }
        else if (typeof value === 'number') {
            return value;
        }
        throw new error_1.FSRSValidationError(`Invalid rating:[${value}]`);
    }
    static state(value) {
        if (typeof value === 'string') {
            const firstLetter = value.charAt(0).toUpperCase();
            const restOfString = value.slice(1).toLowerCase();
            const ret = models_1.State[`${firstLetter}${restOfString}`];
            if (ret === undefined) {
                throw new error_1.FSRSValidationError(`Invalid state:[${value}]`);
            }
            return ret;
        }
        else if (typeof value === 'number') {
            return value;
        }
        throw new error_1.FSRSValidationError(`Invalid state:[${value}]`);
    }
    static time(value) {
        if (value instanceof Date) {
            return value;
        }
        const date = new Date(value);
        if (typeof value === 'object' &&
            value !== null &&
            !Number.isNaN(Date.parse(value) || +date)) {
            return date;
        }
        else if (typeof value === 'string') {
            const timestamp = Date.parse(value);
            if (!Number.isNaN(timestamp)) {
                return new Date(timestamp);
            }
            else {
                throw new error_1.FSRSValidationError(`Invalid date:[${value}]`);
            }
        }
        else if (typeof value === 'number') {
            return new Date(value);
        }
        throw new error_1.FSRSValidationError(`Invalid date:[${value}]`);
    }
    static review_log(log) {
        return {
            ...log,
            due: TypeConvert.time(log.due),
            rating: TypeConvert.rating(log.rating),
            state: TypeConvert.state(log.state),
            review: TypeConvert.time(log.review),
        };
    }
}
exports.TypeConvert = TypeConvert;

  },
  "./default": function (module, exports, require) {
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.generatorParameters = exports.migrateParameters = exports.checkParameters = exports.clipParameters = void 0;
exports.createEmptyCard = createEmptyCard;
const constant_1 = require("./constant");
const convert_1 = require("./convert");
const error_1 = require("./error");
const help_1 = require("./help");
const models_1 = require("./models");
const clipParameters = (parameters, numRelearningSteps, enableShortTerm = constant_1.default_enable_short_term) => {
    const clip = (0, constant_1.CLAMP_PARAMETERS)(constant_1.W17_W18_Ceiling, enableShortTerm).slice(0, parameters.length);
    if (Math.max(0, numRelearningSteps) > 1) {
        const w11 = (0, help_1.clamp)(parameters[11] || 0, clip[11][0], clip[11][1]);
        const w13 = (0, help_1.clamp)(parameters[13] || 0, clip[13][0], clip[13][1]);
        const w14 = (0, help_1.clamp)(parameters[14] || 0, clip[14][0], clip[14][1]);
        const value = -(Math.log(w11) + Math.log(Math.pow(2.0, w13) - 1.0) + w14 * 0.3) /
            numRelearningSteps;
        const w17_w18_ceiling = (0, help_1.clamp)((0, help_1.roundTo)(Math.sqrt(Math.max(value, 0)), 8), 0.01, constant_1.W17_W18_Ceiling);
        if (clip[17])
            clip[17] = [clip[17][0], w17_w18_ceiling];
        if (clip[18])
            clip[18] = [clip[18][0], w17_w18_ceiling];
    }
    return clip.map(([min, max], index) => (0, help_1.clamp)(parameters[index] || 0, min, max));
};
exports.clipParameters = clipParameters;
const checkParameters = (parameters) => {
    const invalid = parameters.find((param) => !Number.isFinite(param));
    if (invalid !== undefined) {
        throw new error_1.FSRSValidationError(`Non-finite or NaN value in parameters ${parameters}`);
    }
    else if (![17, 19, 21].includes(parameters.length)) {
        throw new error_1.FSRSValidationError(`Invalid parameter length: ${parameters.length}. Must be 17, 19 or 21 for FSRSv4, 5 and 6 respectively.`);
    }
    return parameters;
};
exports.checkParameters = checkParameters;
const migrateParameters = (parameters, numRelearningSteps = 0, enableShortTerm = constant_1.default_enable_short_term) => {
    if (parameters === undefined) {
        return [...constant_1.default_w];
    }
    switch (parameters.length) {
        case 21:
            return (0, exports.clipParameters)(Array.from(parameters), numRelearningSteps, enableShortTerm);
        case 19:
            console.debug('[FSRS-6]auto fill w from 19 to 21 length');
            return (0, exports.clipParameters)(Array.from(parameters), numRelearningSteps, enableShortTerm).concat([0.0, constant_1.FSRS5_DEFAULT_DECAY]);
        case 17: {
            const w = (0, exports.clipParameters)(Array.from(parameters), numRelearningSteps, enableShortTerm);
            w[4] = +(w[5] * 2.0 + w[4]).toFixed(8);
            w[5] = +(Math.log(w[5] * 3.0 + 1.0) / 3.0).toFixed(8);
            w[6] = +(w[6] + 0.5).toFixed(8);
            console.debug('[FSRS-6]auto fill w from 17 to 21 length');
            return w.concat([0.0, 0.0, 0.0, constant_1.FSRS5_DEFAULT_DECAY]);
        }
        default:
            console.warn('[FSRS]Invalid parameters length, using default parameters');
            return [...constant_1.default_w];
    }
};
exports.migrateParameters = migrateParameters;
const generatorParameters = (props) => {
    const learning_steps = Array.isArray(props?.learning_steps)
        ? props.learning_steps
        : constant_1.default_learning_steps;
    const relearning_steps = Array.isArray(props?.relearning_steps)
        ? props.relearning_steps
        : constant_1.default_relearning_steps;
    const enable_short_term = props?.enable_short_term ?? constant_1.default_enable_short_term;
    const w = (0, exports.migrateParameters)(props?.w, relearning_steps.length, enable_short_term);
    return {
        request_retention: props?.request_retention || constant_1.default_request_retention,
        maximum_interval: props?.maximum_interval || constant_1.default_maximum_interval,
        w: w,
        enable_fuzz: props?.enable_fuzz ?? constant_1.default_enable_fuzz,
        enable_short_term: enable_short_term,
        learning_steps: learning_steps,
        relearning_steps: relearning_steps,
    };
};
exports.generatorParameters = generatorParameters;
function createEmptyCard(now, afterHandler) {
    const emptyCard = {
        due: now ? convert_1.TypeConvert.time(now) : new Date(),
        stability: 0,
        difficulty: 0,
        elapsed_days: 0,
        scheduled_days: 0,
        reps: 0,
        lapses: 0,
        learning_steps: 0,
        state: models_1.State.New,
        last_review: undefined,
    };
    if (afterHandler && typeof afterHandler === 'function') {
        return afterHandler(emptyCard);
    }
    else {
        return emptyCard;
    }
}

  },
  "./error": function (module, exports, require) {
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.FSRSOperationError = exports.FSRSValidationError = exports.FSRSError = void 0;
class FSRSError extends Error {
    constructor(message = 'FSRS Error') {
        super(message);
        this.name = 'FSRSError';
        Error.captureStackTrace?.(this, FSRSError);
    }
}
exports.FSRSError = FSRSError;
class FSRSValidationError extends FSRSError {
    constructor(message) {
        super(message);
        this.name = 'FSRSValidationError';
        Error.captureStackTrace?.(this, FSRSValidationError);
    }
}
exports.FSRSValidationError = FSRSValidationError;
class FSRSOperationError extends FSRSError {
    constructor(message) {
        super(message);
        this.name = 'FSRSOperationError';
        Error.captureStackTrace?.(this, FSRSOperationError);
    }
}
exports.FSRSOperationError = FSRSOperationError;

  },
  "./fsrs": function (module, exports, require) {
"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.fsrs = exports.FSRS = void 0;
const algorithm_1 = require("./algorithm");
const convert_1 = require("./convert");
const default_1 = require("./default");
const error_1 = require("./error");
const help_1 = require("./help");
const basic_scheduler_1 = __importDefault(require("./impl/basic_scheduler"));
const long_term_scheduler_1 = __importDefault(require("./impl/long_term_scheduler"));
const models_1 = require("./models");
const reschedule_1 = require("./reschedule");
const types_1 = require("./strategies/types");
function applyAfterHandler(value, afterHandler) {
    return typeof afterHandler === 'function'
        ? afterHandler(value)
        : value;
}
class FSRS extends algorithm_1.FSRSAlgorithm {
    constructor(param) {
        super(param);
        this.strategyHandler = new Map();
        const { enable_short_term } = this.parameters;
        this.Scheduler = enable_short_term ? basic_scheduler_1.default : long_term_scheduler_1.default;
    }
    params_handler_proxy() {
        const _this = this;
        return {
            set: function (target, prop, value) {
                if (prop === 'request_retention' && Number.isFinite(value)) {
                    _this.intervalModifier = _this.calculate_interval_modifier(Number(value));
                }
                else if (prop === 'enable_short_term') {
                    _this.Scheduler = value === true ? basic_scheduler_1.default : long_term_scheduler_1.default;
                }
                else if (prop === 'w') {
                    value = (0, default_1.migrateParameters)(value, target.relearning_steps.length, target.enable_short_term);
                    value = (0, default_1.clipParameters)(Array.from(value), target.relearning_steps.length, target.enable_short_term);
                    _this.forgetting_curve = algorithm_1.forgetting_curve.bind(this, value);
                    _this.intervalModifier = _this.calculate_interval_modifier(Number(target.request_retention));
                }
                Reflect.set(target, prop, value);
                return true;
            },
        };
    }
    useStrategy(mode, handler) {
        this.strategyHandler.set(mode, handler);
        return this;
    }
    clearStrategy(mode) {
        if (mode) {
            this.strategyHandler.delete(mode);
        }
        else {
            this.strategyHandler.clear();
        }
        return this;
    }
    getScheduler(card, now) {
        const schedulerStrategy = this.strategyHandler.get(types_1.StrategyMode.SCHEDULER);
        const Scheduler = schedulerStrategy || this.Scheduler;
        const instance = new Scheduler(card, now, this, this.strategyHandler);
        return instance;
    }
    repeat(card, now, afterHandler) {
        const instance = this.getScheduler(card, now);
        const recordLog = instance.preview();
        return applyAfterHandler(recordLog, afterHandler);
    }
    next(card, now, grade, afterHandler) {
        const instance = this.getScheduler(card, now);
        const g = convert_1.TypeConvert.rating(grade);
        if (g === models_1.Rating.Manual) {
            throw new error_1.FSRSValidationError('Cannot review a manual rating');
        }
        const recordLogItem = instance.review(g);
        return applyAfterHandler(recordLogItem, afterHandler);
    }
    get_retrievability(card, now, format = true) {
        const processedCard = convert_1.TypeConvert.card(card);
        now = now ? convert_1.TypeConvert.time(now) : new Date();
        const t = processedCard.state !== models_1.State.New
            ? Math.max((0, help_1.date_diff)(now, processedCard.last_review, 'days'), 0)
            : 0;
        const r = processedCard.state !== models_1.State.New
            ? this.forgetting_curve(t, +processedCard.stability.toFixed(8))
            : 0;
        return format ? `${(r * 100).toFixed(2)}%` : r;
    }
    rollback(card, log, afterHandler) {
        const processedCard = convert_1.TypeConvert.card(card);
        const processedLog = convert_1.TypeConvert.review_log(log);
        if (processedLog.rating === models_1.Rating.Manual) {
            throw new error_1.FSRSValidationError('Cannot rollback a manual rating');
        }
        let last_due;
        let last_review;
        let last_lapses;
        switch (processedLog.state) {
            case models_1.State.New:
                last_due = processedLog.due;
                last_review = undefined;
                last_lapses = 0;
                break;
            case models_1.State.Learning:
            case models_1.State.Relearning:
            case models_1.State.Review:
                last_due = processedLog.review;
                last_review = processedLog.due;
                last_lapses =
                    processedCard.lapses -
                        (processedLog.rating === models_1.Rating.Again &&
                            processedLog.state === models_1.State.Review
                            ? 1
                            : 0);
                break;
        }
        const prevCard = {
            ...processedCard,
            due: last_due,
            stability: processedLog.stability,
            difficulty: processedLog.difficulty,
            elapsed_days: processedLog.last_elapsed_days,
            scheduled_days: processedLog.scheduled_days,
            reps: Math.max(0, processedCard.reps - 1),
            lapses: Math.max(0, last_lapses),
            learning_steps: processedLog.learning_steps,
            state: processedLog.state,
            last_review: last_review,
        };
        return applyAfterHandler(prevCard, afterHandler);
    }
    forget(card, now, reset_count = false, afterHandler) {
        const processedCard = convert_1.TypeConvert.card(card);
        now = convert_1.TypeConvert.time(now);
        const scheduled_days = processedCard.state === models_1.State.New
            ? 0
            : (0, help_1.date_diff)(now, processedCard.due, 'days');
        const forget_log = {
            rating: models_1.Rating.Manual,
            state: processedCard.state,
            due: processedCard.due,
            stability: processedCard.stability,
            difficulty: processedCard.difficulty,
            elapsed_days: 0,
            last_elapsed_days: processedCard.elapsed_days,
            scheduled_days: scheduled_days,
            learning_steps: processedCard.learning_steps,
            review: now,
        };
        const forget_card = {
            ...processedCard,
            due: now,
            stability: 0,
            difficulty: 0,
            elapsed_days: 0,
            scheduled_days: 0,
            reps: reset_count ? 0 : processedCard.reps,
            lapses: reset_count ? 0 : processedCard.lapses,
            learning_steps: 0,
            state: models_1.State.New,
            last_review: processedCard.last_review,
        };
        const recordLogItem = { card: forget_card, log: forget_log };
        return applyAfterHandler(recordLogItem, afterHandler);
    }
    reschedule(current_card, reviews = [], options = {}) {
        const { recordLogHandler, reviewsOrderBy, skipManual = true, now = new Date(), update_memory_state: updateMemoryState = false, } = options;
        if (reviewsOrderBy && typeof reviewsOrderBy === 'function') {
            reviews.sort(reviewsOrderBy);
        }
        if (skipManual) {
            reviews = reviews.filter((review) => review.rating !== models_1.Rating.Manual);
        }
        const rescheduleSvc = new reschedule_1.Reschedule(this);
        const collections = rescheduleSvc.reschedule(options.first_card || (0, default_1.createEmptyCard)(), reviews);
        const len = collections.length;
        const cur_card = convert_1.TypeConvert.card(current_card);
        const manual_item = rescheduleSvc.calculateManualRecord(cur_card, now, len ? collections[len - 1] : undefined, updateMemoryState);
        return {
            collections: typeof recordLogHandler === 'function'
                ? collections.map(recordLogHandler)
                : collections,
            reschedule_item: manual_item
                ? applyAfterHandler(manual_item, recordLogHandler)
                : null,
        };
    }
}
exports.FSRS = FSRS;
const fsrs = (params) => {
    return new FSRS(params || {});
};
exports.fsrs = fsrs;

  },
  "./help": function (module, exports, require) {
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.Grades = void 0;
exports.date_scheduler = date_scheduler;
exports.date_diff = date_diff;
exports.formatDate = formatDate;
exports.show_diff_message = show_diff_message;
exports.fixDate = fixDate;
exports.fixState = fixState;
exports.fixRating = fixRating;
exports.get_fuzz_range = get_fuzz_range;
exports.clamp = clamp;
exports.roundTo = roundTo;
exports.dateDiffInDays = dateDiffInDays;
const convert_1 = require("./convert");
const error_1 = require("./error");
const models_1 = require("./models");
Date.prototype.scheduler = function (t, isDay) {
    return date_scheduler(this, t, isDay);
};
Date.prototype.diff = function (pre, unit) {
    return date_diff(this, pre, unit);
};
Date.prototype.format = function () {
    return formatDate(this);
};
Date.prototype.dueFormat = function (last_review, unit, timeUnit) {
    return show_diff_message(this, last_review, unit, timeUnit);
};
function date_scheduler(now, t, isDay) {
    return new Date(isDay
        ? convert_1.TypeConvert.time(now).getTime() + t * 24 * 60 * 60 * 1000
        : convert_1.TypeConvert.time(now).getTime() + t * 60 * 1000);
}
function date_diff(now, pre, unit) {
    if (!now || !pre) {
        throw new error_1.FSRSValidationError('Invalid date');
    }
    const diff = convert_1.TypeConvert.time(now).getTime() - convert_1.TypeConvert.time(pre).getTime();
    let r = 0;
    switch (unit) {
        case 'days':
            r = Math.floor(diff / (24 * 60 * 60 * 1000));
            break;
        case 'minutes':
            r = Math.floor(diff / (60 * 1000));
            break;
    }
    return r;
}
function formatDate(dateInput) {
    const date = convert_1.TypeConvert.time(dateInput);
    const year = date.getFullYear();
    const month = date.getMonth() + 1;
    const day = date.getDate();
    const hours = date.getHours();
    const minutes = date.getMinutes();
    const seconds = date.getSeconds();
    return `${year}-${padZero(month)}-${padZero(day)} ${padZero(hours)}:${padZero(minutes)}:${padZero(seconds)}`;
}
function padZero(num) {
    return num < 10 ? `0${num}` : `${num}`;
}
const TIMEUNIT = [60, 60, 24, 31, 12];
const TIMEUNITFORMAT = ['second', 'min', 'hour', 'day', 'month', 'year'];
function show_diff_message(due, last_review, unit, timeUnit = TIMEUNITFORMAT) {
    due = convert_1.TypeConvert.time(due);
    last_review = convert_1.TypeConvert.time(last_review);
    if (timeUnit.length !== TIMEUNITFORMAT.length) {
        timeUnit = TIMEUNITFORMAT;
    }
    let diff = due.getTime() - last_review.getTime();
    let i = 0;
    diff /= 1000;
    for (i = 0; i < TIMEUNIT.length; i++) {
        if (diff < TIMEUNIT[i]) {
            break;
        }
        else {
            diff /= TIMEUNIT[i];
        }
    }
    return `${Math.floor(diff)}${unit ? timeUnit[i] : ''}`;
}
function fixDate(value) {
    return convert_1.TypeConvert.time(value);
}
function fixState(value) {
    return convert_1.TypeConvert.state(value);
}
function fixRating(value) {
    return convert_1.TypeConvert.rating(value);
}
exports.Grades = Object.freeze([
    models_1.Rating.Again,
    models_1.Rating.Hard,
    models_1.Rating.Good,
    models_1.Rating.Easy,
]);
const FUZZ_RANGES = [
    {
        start: 2.5,
        end: 7.0,
        factor: 0.15,
    },
    {
        start: 7.0,
        end: 20.0,
        factor: 0.1,
    },
    {
        start: 20.0,
        end: Infinity,
        factor: 0.05,
    },
];
function get_fuzz_range(interval, elapsed_days, maximum_interval) {
    let delta = 1.0;
    for (const range of FUZZ_RANGES) {
        delta +=
            range.factor * Math.max(Math.min(interval, range.end) - range.start, 0.0);
    }
    interval = Math.min(interval, maximum_interval);
    let min_ivl = Math.max(2, Math.round(interval - delta));
    const max_ivl = Math.min(Math.round(interval + delta), maximum_interval);
    if (interval > elapsed_days) {
        min_ivl = Math.max(min_ivl, elapsed_days + 1);
    }
    min_ivl = Math.min(min_ivl, max_ivl);
    return { min_ivl, max_ivl };
}
function clamp(value, min, max) {
    return Math.min(Math.max(value, min), max);
}
function roundTo(num, decimals) {
    const factor = 10 ** decimals;
    return Math.round(num * factor) / factor;
}
function dateDiffInDays(last, cur) {
    const utc1 = Date.UTC(last.getUTCFullYear(), last.getUTCMonth(), last.getUTCDate());
    const utc2 = Date.UTC(cur.getUTCFullYear(), cur.getUTCMonth(), cur.getUTCDate());
    return Math.floor((utc2 - utc1) / 86400000);
}

  },
  "./impl/basic_scheduler": function (module, exports, require) {
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const abstract_scheduler_1 = require("../abstract_scheduler");
const convert_1 = require("../convert");
const help_1 = require("../help");
const models_1 = require("../models");
const strategies_1 = require("../strategies");
const learning_steps_1 = require("../strategies/learning_steps");
class BasicScheduler extends abstract_scheduler_1.AbstractScheduler {
    constructor(card, now, algorithm, strategies) {
        super(card, now, algorithm, strategies);
        let learningStepStrategy = learning_steps_1.BasicLearningStepsStrategy;
        if (this.strategies) {
            const custom_strategy = this.strategies.get(strategies_1.StrategyMode.LEARNING_STEPS);
            if (custom_strategy) {
                learningStepStrategy = custom_strategy;
            }
        }
        this.learningStepsStrategy = learningStepStrategy;
    }
    getLearningInfo(card, grade) {
        const parameters = this.algorithm.parameters;
        card.learning_steps = card.learning_steps || 0;
        const steps_strategy = this.learningStepsStrategy(parameters, card.state, card.learning_steps);
        const scheduled_minutes = Math.max(0, steps_strategy[grade]?.scheduled_minutes ?? 0);
        const next_steps = Math.max(0, steps_strategy[grade]?.next_step ?? 0);
        return {
            scheduled_minutes,
            next_steps,
        };
    }
    applyLearningSteps(nextCard, grade, to_state) {
        const { scheduled_minutes, next_steps } = this.getLearningInfo(this.current, grade);
        if (scheduled_minutes > 0 &&
            scheduled_minutes < 1440) {
            nextCard.learning_steps = next_steps;
            nextCard.scheduled_days = 0;
            nextCard.state = to_state;
            nextCard.due = (0, help_1.date_scheduler)(this.review_time, Math.round(scheduled_minutes), false);
        }
        else {
            nextCard.state = models_1.State.Review;
            if (scheduled_minutes >= 1440) {
                nextCard.learning_steps = next_steps;
                nextCard.due = (0, help_1.date_scheduler)(this.review_time, Math.round(scheduled_minutes), false);
                nextCard.scheduled_days = Math.floor(scheduled_minutes / 1440);
            }
            else {
                nextCard.learning_steps = 0;
                const interval = this.algorithm.next_interval(nextCard.stability, this.elapsed_days);
                nextCard.scheduled_days = interval;
                nextCard.due = (0, help_1.date_scheduler)(this.review_time, interval, true);
            }
        }
    }
    newState(grade) {
        const exist = this.next.get(grade);
        if (exist) {
            return exist;
        }
        const next = this.next_ds(this.elapsed_days, grade);
        this.applyLearningSteps(next, grade, models_1.State.Learning);
        const item = {
            card: next,
            log: this.buildLog(grade),
        };
        this.next.set(grade, item);
        return item;
    }
    learningState(grade) {
        const exist = this.next.get(grade);
        if (exist) {
            return exist;
        }
        const next = this.next_ds(this.elapsed_days, grade);
        this.applyLearningSteps(next, grade, this.last.state);
        const item = {
            card: next,
            log: this.buildLog(grade),
        };
        this.next.set(grade, item);
        return item;
    }
    reviewState(grade) {
        const exist = this.next.get(grade);
        if (exist) {
            return exist;
        }
        const interval = this.elapsed_days;
        const retrievability = this.algorithm.forgetting_curve(interval, this.current.stability);
        const next_again = this.next_ds(interval, models_1.Rating.Again, retrievability);
        const next_hard = this.next_ds(interval, models_1.Rating.Hard, retrievability);
        const next_good = this.next_ds(interval, models_1.Rating.Good, retrievability);
        const next_easy = this.next_ds(interval, models_1.Rating.Easy, retrievability);
        this.next_interval(next_hard, next_good, next_easy, interval);
        this.next_state(next_hard, next_good, next_easy);
        this.applyLearningSteps(next_again, models_1.Rating.Again, models_1.State.Relearning);
        next_again.lapses += 1;
        const item_again = {
            card: next_again,
            log: this.buildLog(models_1.Rating.Again),
        };
        const item_hard = {
            card: next_hard,
            log: super.buildLog(models_1.Rating.Hard),
        };
        const item_good = {
            card: next_good,
            log: super.buildLog(models_1.Rating.Good),
        };
        const item_easy = {
            card: next_easy,
            log: super.buildLog(models_1.Rating.Easy),
        };
        this.next.set(models_1.Rating.Again, item_again);
        this.next.set(models_1.Rating.Hard, item_hard);
        this.next.set(models_1.Rating.Good, item_good);
        this.next.set(models_1.Rating.Easy, item_easy);
        return this.next.get(grade);
    }
    next_ds(t, g, r) {
        const next_state = this.algorithm.next_state({
            difficulty: this.current.difficulty,
            stability: this.current.stability,
        }, t, g, r);
        const card = convert_1.TypeConvert.card(this.current);
        card.difficulty = next_state.difficulty;
        card.stability = next_state.stability;
        return card;
    }
    next_interval(next_hard, next_good, next_easy, interval) {
        let hard_interval, good_interval;
        hard_interval = this.algorithm.next_interval(next_hard.stability, interval);
        good_interval = this.algorithm.next_interval(next_good.stability, interval);
        hard_interval = Math.min(hard_interval, good_interval);
        good_interval = Math.max(good_interval, hard_interval + 1);
        const easy_interval = Math.max(this.algorithm.next_interval(next_easy.stability, interval), good_interval + 1);
        next_hard.scheduled_days = hard_interval;
        next_hard.due = (0, help_1.date_scheduler)(this.review_time, hard_interval, true);
        next_good.scheduled_days = good_interval;
        next_good.due = (0, help_1.date_scheduler)(this.review_time, good_interval, true);
        next_easy.scheduled_days = easy_interval;
        next_easy.due = (0, help_1.date_scheduler)(this.review_time, easy_interval, true);
    }
    next_state(next_hard, next_good, next_easy) {
        next_hard.state = models_1.State.Review;
        next_hard.learning_steps = 0;
        next_good.state = models_1.State.Review;
        next_good.learning_steps = 0;
        next_easy.state = models_1.State.Review;
        next_easy.learning_steps = 0;
    }
}
exports.default = BasicScheduler;

  },
  "./impl/long_term_scheduler": function (module, exports, require) {
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const abstract_scheduler_1 = require("../abstract_scheduler");
const convert_1 = require("../convert");
const help_1 = require("../help");
const models_1 = require("../models");
class LongTermScheduler extends abstract_scheduler_1.AbstractScheduler {
    newState(grade) {
        const exist = this.next.get(grade);
        if (exist) {
            return exist;
        }
        this.current.scheduled_days = 0;
        this.current.elapsed_days = 0;
        const first_interval = 0;
        const next_again = this.next_ds(first_interval, models_1.Rating.Again);
        const next_hard = this.next_ds(first_interval, models_1.Rating.Hard);
        const next_good = this.next_ds(first_interval, models_1.Rating.Good);
        const next_easy = this.next_ds(first_interval, models_1.Rating.Easy);
        this.next_interval(next_again, next_hard, next_good, next_easy, first_interval);
        this.next_state(next_again, next_hard, next_good, next_easy);
        this.update_next(next_again, next_hard, next_good, next_easy);
        return this.next.get(grade);
    }
    next_ds(t, g, r) {
        const next_state = this.algorithm.next_state({
            difficulty: this.current.difficulty,
            stability: this.current.stability,
        }, t, g, r);
        const card = convert_1.TypeConvert.card(this.current);
        card.difficulty = next_state.difficulty;
        card.stability = next_state.stability;
        return card;
    }
    learningState(grade) {
        return this.reviewState(grade);
    }
    reviewState(grade) {
        const exist = this.next.get(grade);
        if (exist) {
            return exist;
        }
        const interval = this.elapsed_days;
        const retrievability = this.algorithm.forgetting_curve(interval, this.current.stability);
        const next_again = this.next_ds(interval, models_1.Rating.Again, retrievability);
        const next_hard = this.next_ds(interval, models_1.Rating.Hard, retrievability);
        const next_good = this.next_ds(interval, models_1.Rating.Good, retrievability);
        const next_easy = this.next_ds(interval, models_1.Rating.Easy, retrievability);
        this.next_interval(next_again, next_hard, next_good, next_easy, interval);
        this.next_state(next_again, next_hard, next_good, next_easy);
        next_again.lapses += 1;
        this.update_next(next_again, next_hard, next_good, next_easy);
        return this.next.get(grade);
    }
    next_interval(next_again, next_hard, next_good, next_easy, interval) {
        let again_interval, hard_interval, good_interval, easy_interval;
        again_interval = this.algorithm.next_interval(next_again.stability, interval);
        hard_interval = this.algorithm.next_interval(next_hard.stability, interval);
        good_interval = this.algorithm.next_interval(next_good.stability, interval);
        easy_interval = this.algorithm.next_interval(next_easy.stability, interval);
        again_interval = Math.min(again_interval, hard_interval);
        hard_interval = Math.max(hard_interval, again_interval + 1);
        good_interval = Math.max(good_interval, hard_interval + 1);
        easy_interval = Math.max(easy_interval, good_interval + 1);
        next_again.scheduled_days = again_interval;
        next_again.due = (0, help_1.date_scheduler)(this.review_time, again_interval, true);
        next_hard.scheduled_days = hard_interval;
        next_hard.due = (0, help_1.date_scheduler)(this.review_time, hard_interval, true);
        next_good.scheduled_days = good_interval;
        next_good.due = (0, help_1.date_scheduler)(this.review_time, good_interval, true);
        next_easy.scheduled_days = easy_interval;
        next_easy.due = (0, help_1.date_scheduler)(this.review_time, easy_interval, true);
    }
    next_state(next_again, next_hard, next_good, next_easy) {
        next_again.state = models_1.State.Review;
        next_again.learning_steps = 0;
        next_hard.state = models_1.State.Review;
        next_hard.learning_steps = 0;
        next_good.state = models_1.State.Review;
        next_good.learning_steps = 0;
        next_easy.state = models_1.State.Review;
        next_easy.learning_steps = 0;
    }
    update_next(next_again, next_hard, next_good, next_easy) {
        const item_again = {
            card: next_again,
            log: this.buildLog(models_1.Rating.Again),
        };
        const item_hard = {
            card: next_hard,
            log: super.buildLog(models_1.Rating.Hard),
        };
        const item_good = {
            card: next_good,
            log: super.buildLog(models_1.Rating.Good),
        };
        const item_easy = {
            card: next_easy,
            log: super.buildLog(models_1.Rating.Easy),
        };
        this.next.set(models_1.Rating.Again, item_again);
        this.next.set(models_1.Rating.Hard, item_hard);
        this.next.set(models_1.Rating.Good, item_good);
        this.next.set(models_1.Rating.Easy, item_easy);
    }
}
exports.default = LongTermScheduler;

  },
  "./index": function (module, exports, require) {
"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __exportStar = (this && this.__exportStar) || function(m, exports) {
    for (var p in m) if (p !== "default" && !Object.prototype.hasOwnProperty.call(exports, p)) __createBinding(exports, m, p);
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.State = exports.Rating = void 0;
__exportStar(require("./abstract_scheduler"), exports);
__exportStar(require("./algorithm"), exports);
__exportStar(require("./constant"), exports);
__exportStar(require("./convert"), exports);
__exportStar(require("./default"), exports);
__exportStar(require("./fsrs"), exports);
__exportStar(require("./help"), exports);
__exportStar(require("./impl/basic_scheduler"), exports);
__exportStar(require("./impl/long_term_scheduler"), exports);
var models_1 = require("./models");
Object.defineProperty(exports, "Rating", { enumerable: true, get: function () { return models_1.Rating; } });
Object.defineProperty(exports, "State", { enumerable: true, get: function () { return models_1.State; } });
__exportStar(require("./strategies"), exports);

  },
  "./models": function (module, exports, require) {
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.Rating = exports.State = void 0;
var State;
(function (State) {
    State[State["New"] = 0] = "New";
    State[State["Learning"] = 1] = "Learning";
    State[State["Review"] = 2] = "Review";
    State[State["Relearning"] = 3] = "Relearning";
})(State || (exports.State = State = {}));
var Rating;
(function (Rating) {
    Rating[Rating["Manual"] = 0] = "Manual";
    Rating[Rating["Again"] = 1] = "Again";
    Rating[Rating["Hard"] = 2] = "Hard";
    Rating[Rating["Good"] = 3] = "Good";
    Rating[Rating["Easy"] = 4] = "Easy";
})(Rating || (exports.Rating = Rating = {}));

  },
  "./reschedule": function (module, exports, require) {
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.Reschedule = void 0;
const convert_1 = require("./convert");
const default_1 = require("./default");
const error_1 = require("./error");
const help_1 = require("./help");
const models_1 = require("./models");
class Reschedule {
    constructor(fsrs) {
        this.fsrs = fsrs;
    }
    replay(card, reviewed, rating) {
        return this.fsrs.next(card, reviewed, rating);
    }
    handleManualRating(card, state, reviewed, elapsed_days, stability, difficulty, due) {
        if (typeof state === 'undefined') {
            throw new error_1.FSRSValidationError('reschedule: state is required for manual rating');
        }
        let log;
        let next_card;
        if (state === models_1.State.New) {
            log = {
                rating: models_1.Rating.Manual,
                state: state,
                due: due ?? reviewed,
                stability: card.stability,
                difficulty: card.difficulty,
                elapsed_days: elapsed_days,
                last_elapsed_days: card.elapsed_days,
                scheduled_days: card.scheduled_days,
                learning_steps: card.learning_steps,
                review: reviewed,
            };
            next_card = (0, default_1.createEmptyCard)(reviewed);
            next_card.last_review = reviewed;
        }
        else {
            if (typeof due === 'undefined') {
                throw new error_1.FSRSValidationError('reschedule: due is required for manual rating');
            }
            const scheduled_days = (0, help_1.date_diff)(due, reviewed, 'days');
            log = {
                rating: models_1.Rating.Manual,
                state: card.state,
                due: card.last_review || card.due,
                stability: card.stability,
                difficulty: card.difficulty,
                elapsed_days: elapsed_days,
                last_elapsed_days: card.elapsed_days,
                scheduled_days: card.scheduled_days,
                learning_steps: card.learning_steps,
                review: reviewed,
            };
            next_card = {
                ...card,
                state: state,
                due: due,
                last_review: reviewed,
                stability: stability || card.stability,
                difficulty: difficulty || card.difficulty,
                elapsed_days: elapsed_days,
                scheduled_days: scheduled_days,
                reps: card.reps + 1,
            };
        }
        return { card: next_card, log };
    }
    reschedule(current_card, reviews) {
        const collections = [];
        let cur_card = (0, default_1.createEmptyCard)(current_card.due);
        for (const review of reviews) {
            let item;
            review.review = convert_1.TypeConvert.time(review.review);
            if (review.rating === models_1.Rating.Manual) {
                let interval = 0;
                if (cur_card.state !== models_1.State.New && cur_card.last_review) {
                    interval = (0, help_1.date_diff)(review.review, cur_card.last_review, 'days');
                }
                item = this.handleManualRating(cur_card, review.state, review.review, interval, review.stability, review.difficulty, review.due ? convert_1.TypeConvert.time(review.due) : undefined);
            }
            else {
                item = this.replay(cur_card, review.review, review.rating);
            }
            collections.push(item);
            cur_card = item.card;
        }
        return collections;
    }
    calculateManualRecord(current_card, now, record_log_item, update_memory) {
        if (!record_log_item) {
            return null;
        }
        const { card: reschedule_card, log } = record_log_item;
        const cur_card = convert_1.TypeConvert.card(current_card);
        if (cur_card.due.getTime() === reschedule_card.due.getTime()) {
            return null;
        }
        cur_card.scheduled_days = (0, help_1.date_diff)(reschedule_card.due, cur_card.due, 'days');
        return this.handleManualRating(cur_card, reschedule_card.state, convert_1.TypeConvert.time(now), log.elapsed_days, update_memory ? reschedule_card.stability : undefined, update_memory ? reschedule_card.difficulty : undefined, reschedule_card.due);
    }
}
exports.Reschedule = Reschedule;

  },
  "./strategies/index": function (module, exports, require) {
"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __exportStar = (this && this.__exportStar) || function(m, exports) {
    for (var p in m) if (p !== "default" && !Object.prototype.hasOwnProperty.call(exports, p)) __createBinding(exports, m, p);
};
Object.defineProperty(exports, "__esModule", { value: true });
__exportStar(require("./learning_steps"), exports);
__exportStar(require("./seed"), exports);
__exportStar(require("./types"), exports);

  },
  "./strategies/learning_steps": function (module, exports, require) {
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.BasicLearningStepsStrategy = exports.ConvertStepUnitToMinutes = void 0;
const error_1 = require("../error");
const models_1 = require("../models");
const ConvertStepUnitToMinutes = (step) => {
    const unit = step.slice(-1);
    const value = parseInt(step.slice(0, -1), 10);
    if (Number.isNaN(value) || !Number.isFinite(value) || value < 0) {
        throw new error_1.FSRSValidationError(`Invalid step value: ${step}`);
    }
    switch (unit) {
        case 'm':
            return value;
        case 'h':
            return value * 60;
        case 'd':
            return value * 1440;
        default:
            throw new error_1.FSRSValidationError(`Invalid step unit: ${step}, expected m/h/d`);
    }
};
exports.ConvertStepUnitToMinutes = ConvertStepUnitToMinutes;
const BasicLearningStepsStrategy = (params, state, cur_step) => {
    const learning_steps = state === models_1.State.Relearning || state === models_1.State.Review
        ? params.relearning_steps
        : params.learning_steps;
    const steps_length = learning_steps.length;
    if (steps_length === 0 || cur_step >= steps_length)
        return {};
    const firstStep = learning_steps[0];
    const toMinutes = exports.ConvertStepUnitToMinutes;
    const getAgainInterval = () => {
        return toMinutes(firstStep);
    };
    const getHardInterval = () => {
        if (steps_length === 1)
            return Math.round(toMinutes(firstStep) * 1.5);
        const nextStep = learning_steps[1];
        return Math.round((toMinutes(firstStep) + toMinutes(nextStep)) / 2);
    };
    const getStepInfo = (index) => {
        if (index < 0 || index >= steps_length) {
            return null;
        }
        else {
            return learning_steps[index];
        }
    };
    const getGoodMinutes = (step) => {
        return toMinutes(step);
    };
    const result = {};
    const step_info = getStepInfo(Math.max(0, cur_step));
    if (state === models_1.State.Review) {
        result[models_1.Rating.Again] = {
            scheduled_minutes: toMinutes(step_info),
            next_step: 0,
        };
        return result;
    }
    else {
        result[models_1.Rating.Again] = {
            scheduled_minutes: getAgainInterval(),
            next_step: 0,
        };
        result[models_1.Rating.Hard] = {
            scheduled_minutes: getHardInterval(),
            next_step: cur_step,
        };
        const next_info = getStepInfo(cur_step + 1);
        if (next_info) {
            const nextMin = getGoodMinutes(next_info);
            if (nextMin) {
                result[models_1.Rating.Good] = {
                    scheduled_minutes: Math.round(nextMin),
                    next_step: cur_step + 1,
                };
            }
        }
    }
    return result;
};
exports.BasicLearningStepsStrategy = BasicLearningStepsStrategy;

  },
  "./strategies/seed": function (module, exports, require) {
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.DefaultInitSeedStrategy = DefaultInitSeedStrategy;
exports.GenSeedStrategyWithCardId = GenSeedStrategyWithCardId;
function DefaultInitSeedStrategy() {
    const time = this.review_time.getTime();
    const reps = this.current.reps;
    const mul = this.current.difficulty * this.current.stability;
    return `${time}_${reps}_${mul}`;
}
function GenSeedStrategyWithCardId(card_id_field) {
    return function () {
        const card_id = Reflect.get(this.current, card_id_field) ?? 0;
        const reps = this.current.reps;
        return String(card_id + reps || 0);
    };
}

  },
  "./strategies/types": function (module, exports, require) {
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.StrategyMode = void 0;
var StrategyMode;
(function (StrategyMode) {
    StrategyMode["SCHEDULER"] = "Scheduler";
    StrategyMode["LEARNING_STEPS"] = "LearningSteps";
    StrategyMode["SEED"] = "Seed";
})(StrategyMode || (exports.StrategyMode = StrategyMode = {}));

  },
  "./types": function (module, exports, require) {
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });

  }
  };
  const cache = {};
  const resolver = (de, alvo) => {
    const partes = de.split('/').slice(0, -1);
    alvo.split('/').forEach((p) => { if (p === '..') partes.pop(); else if (p !== '.') partes.push(p); });
    const base = partes.join('/');
    return fontes[base] ? base : base + '/index';
  };
  const carregar = (id) => {
    if (cache[id]) return cache[id].exports;
    if (!fontes[id]) throw new Error('ts-fsrs: módulo ausente ' + id);
    const module = { exports: {} }; cache[id] = module;
    fontes[id](module, module.exports, (alvo) => carregar(resolver(id, alvo)));
    return module.exports;
  };
  return carregar('./index');
})();

"use strict";
const { useState, useEffect, useMemo, useCallback, useRef } = React;
const APP_VERSION = "3.0.1";
/* ============================================================
   PLANEJAMENTO DE ESTUDOS — provas de residência (Unifesp e USP-SP)
   Cronograma padrão: MEDPlanner | MEDCURSO 2026 (Notion); outro curso entra pelo importador
   Bônus: Estatísticas de Aula Bônus USP-SP e Unifesp (2021-2025)
   Meta semanal em PONTOS: aula 5 · bônus 3 · questões 2 · revisão (flashcards) 1
   Capacidade: minutos por dia, a partir dos blocos do internato e da escala de cada mês
   (cada ponto vale "minPorPonto" minutos); sem internato configurado, pontos fixos por semana
   ============================================================ */
/* ---------- botão voltar do celular ---------- */
// O voltar nunca fecha o app: fecha o que estiver aberto por cima (imagem ampliada, avaliação, editor, sessão de
// estudo) e, sem nada aberto, leva para a aba Semana, a tela inicial; na Semana, só sobe para o topo. Cada tela por
// cima registra o que o voltar faz nela (useVoltar); vale a última aberta. Para o navegador não sair do app, o
// histórico ganha entradas "de guarda". O Chrome pula entradas criadas sem um toque do usuário, então elas são
// repostas a cada toque, até GUARDAS_VOLTAR: cada voltar seguido, sem tocar na tela, gasta uma.
const GUARDAS_VOLTAR = 20;
const Voltar = {
    pilha: [],
    registrar(fn) { const e = { fn }; this.pilha.push(e); return () => { const i = this.pilha.indexOf(e); if (i >= 0)
        this.pilha.splice(i, 1); }; },
    topo() { return this.pilha[this.pilha.length - 1]; },
};
function useVoltar(ativo, fn) {
    const ref = useRef(fn);
    ref.current = fn;
    useEffect(() => (ativo ? Voltar.registrar(() => ref.current()) : undefined), [ativo]);
}
// Tema no estilo do Claude em modo noturno, em tons suaves: cinzas quentes, texto marfim e acento terracota
// (todas as cores de texto passam no contraste mínimo WCAG AA de 4,5:1 sobre os fundos usados)
const C = {
    base: "#2A2826", noite: "#232120", surface: "#33302D", line: "#423F3A",
    ink: "#ECE7DE", ink2: "#B5AFA5", ink3: "#A39D93",
    acento: "#D99079", acentoSuave: "#3C2E28", acentoBorda: "#8A6152", // borda dos botões secundários: acento a meia força
    ok: "#A6C29A", rev: "#9BC3B9", card: "#A3B9D6", star: "#DABA78",
    amber: "#D4AA68", amberSoft: "#3B3328", red: "#E8A097",
    cumprido: "#93C18C", falta: "#B3665D", contorno: "#8C867C", // gráfico de barras: cumprido, não cumprido, contorno
    veu: "rgba(18,17,16,0.72)",
};
// fontes: serifa para títulos e conteúdo (como a do Claude; Georgia é a alternativa livre), sans para a interface
const SANS = "system-ui, -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif";
const SERIF = "Georgia, 'Iowan Old Style', 'Palatino Linotype', 'Times New Roman', serif";
// cor do anel conforme a porcentagem cumprida: vermelho → laranja → amarelo → verde
const ESCALA_PROGRESSO = [[0, "#D9776F"], [1 / 3, "#DD9B6E"], [2 / 3, "#D9BF7A"], [1, "#8FC08A"]];
function corDoProgresso(pct) {
    const p = Math.min(1, Math.max(0, Number(pct) || 0));
    let i = 0;
    while (i < ESCALA_PROGRESSO.length - 2 && p > ESCALA_PROGRESSO[i + 1][0])
        i++;
    const [p0, c0] = ESCALA_PROGRESSO[i], [p1, c1] = ESCALA_PROGRESSO[i + 1], t = (p - p0) / (p1 - p0);
    const rgb = (h) => [1, 3, 5].map((k) => parseInt(h.slice(k, k + 2), 16));
    const a = rgb(c0), b = rgb(c1);
    return "#" + a.map((v, k) => Math.round(v + (b[k] - v) * t).toString(16).padStart(2, "0")).join("").toUpperCase();
}
const AREAS = { "CLÍNICA": "#CDBFA8", "CIRURGIA": "#94AFCF", "PEDIATRIA": "#CF9DB3", "GO": "#AE9CCF", "PREVENTIVA": "#9DBD8E" };
const areaColor = (a) => AREAS[a] || C.ink2;
const NOME_AREA = { "CLÍNICA": "Clínica", "CIRURGIA": "Cirurgia", "PEDIATRIA": "Pediatria", "GO": "Ginecologia e Obstetrícia", "PREVENTIVA": "Preventiva" };
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const parse = (s) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return iso(d); };
const diffDays = (a, b) => Math.round((parse(b) - parse(a)) / 86400000);
// "hoje" sempre no horário de São Paulo, qualquer que seja o fuso do aparelho
const FUSO = "America/Sao_Paulo";
const hojeISO = () => dataISO(Date.now());
let FMT_ISO = null; // criar o formatador custa caro: um só para o app inteiro
function dataISO(ms) {
    try {
        if (!FMT_ISO)
            FMT_ISO = new Intl.DateTimeFormat("en-CA", { timeZone: FUSO, year: "numeric", month: "2-digit", day: "2-digit" });
        return FMT_ISO.format(new Date(ms));
    }
    catch {
        return iso(new Date(ms));
    }
}
// datas formatadas uma vez por dia e guardadas (toLocaleDateString monta um formatador a cada chamada, e o plano e o
// gráfico chamam centenas de vezes)
const memoData = (f) => { const m = new Map(); return (s) => { let v = m.get(s); if (v === undefined) {
    v = f(s);
    if (m.size > 4000)
        m.clear();
    m.set(s, v);
} return v; }; };
const fmt = memoData((s) => parse(s).toLocaleDateString("pt-BR", { day: "2-digit", month: "short" }));
const fmtCurto = memoData((s) => parse(s).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" }));
// a semana de estudo começa no sábado, acompanhando a liberação das aulas do Medcurso
const sabado = (s) => { const d = parse(s); return addDays(s, -((d.getDay() + 1) % 7)); };
const rotuloSemana = (s) => `${fmt(s)} a ${fmt(addDays(s, 6))}`;
/* ---------- pesos ---------- */
const PESO = { aula: 5, bonus: 3, questoes: 2, revisao: 1 };
/* ---------- escada nativa do Medcurso ---------- */
const ESCADA = [
    { nome: "Aula", dias: 0, tipo: "aula" },
    { nome: "Questões pós-aula", dias: 2, tipo: "questoes" },
    { nome: "Revisão 1 semana", dias: 7, tipo: "revisao" },
    { nome: "Revisão 1 mês", dias: 30, tipo: "revisao" },
    { nome: "Revisão 2 meses", dias: 60, tipo: "revisao" },
    { nome: "Revisão 4 meses", dias: 120, tipo: "revisao" },
    { nome: "Revisão 6 meses", dias: 180, tipo: "revisao" },
];
const CONCLUIDO = 7;
const TRILHAS = { A: [25, 20, 15, 10, 5], B: [15, 10, 10, 5, 5], C: [10, 10, 5, 5, 5], ND: [10, 10, 5, 5, 5] };
const qEtapa = (t, e) => (e < 1 ? 0 : (TRILHAS[t] || TRILHAS.ND)[Math.min(e - 1, 4)]);
/* ---------- cronograma padrão (MEDCURSO 2026) ---------- */
const CRONO_PADRAO = [
    ["01", "GO", "Ciclo menstrual e anticoncepção", "A"], ["01", "CLÍNICA", "Glomerulopatias I (nefrítica, GNRP)", "C"],
    ["02", "GO", "Amenorreia e ovário policístico", "A"], ["02", "CLÍNICA", "Glomerulopatias II (síndrome nefrótica)", "C"],
    ["03", "CIRURGIA", "Trauma I: avaliação inicial e trauma de tórax", "C"], ["03", "CIRURGIA", "Trauma II: abdome, pelve e TCE", "A"],
    ["04", "CLÍNICA", "Distúrbio hidroeletrolítico", "C"], ["04", "GO", "Diagnóstico de gravidez e pré-natal", "A"],
    ["05", "CLÍNICA", "Insuficiência renal", "C"], ["05", "CLÍNICA", "Distúrbio ácido-básico", "C"],
    ["06", "PREVENTIVA", "Medidas de saúde coletiva", "A"], ["06", "PEDIATRIA", "Neonatologia I", "A"],
    ["08", "PREVENTIVA", "Estudos epidemiológicos", "A"], ["08", "CIRURGIA", "Urologia", "B"],
    ["09", "PEDIATRIA", "Neonatologia II", "A"], ["09", "CLÍNICA", "Introdução à reumatologia e artrites", "C"],
    ["10", "CLÍNICA", "Gota; febre reumática", "C"], ["10", "PREVENTIVA", "Epidemiologia clínica", "A"],
    ["11", "CIRURGIA", "Queimadura e cirurgia plástica", "B"], ["11", "GO", "Assistência ao parto e parto prematuro", "A"],
    ["12", "CLÍNICA", "Colagenoses", "C"], ["12", "PREVENTIVA", "Vigilância da saúde", "A"],
    ["13", "PREVENTIVA", "Saúde do trabalhador + ética médica", "ND"], ["13", "CIRURGIA", "Cirurgia pediátrica", "A"],
    ["14", "PEDIATRIA", "Aleitamento materno", "A"], ["14", "CLÍNICA", "Vasculites", "C"],
    ["15", "CLÍNICA", "Anemias I (ferropriva, megaloblástica)", "C"], ["15", "PEDIATRIA", "Crescimento, desenvolvimento e puberdade", "A"],
    ["16", "CLÍNICA", "Leucemias agudas e crônicas", "C"], ["16", "CLÍNICA", "Anemias II (hemolíticas, falciforme)", "C"],
    ["17", "CIRURGIA", "Pré-operatório, risco cirúrgico e complicações", "A"], ["17", "CLÍNICA", "Linfomas e mieloma múltiplo", "C"],
    ["18", "CLÍNICA", "Distúrbios da hemostasia", "C"], ["18", "CIRURGIA", "Hérnias da parede abdominal", "ND"],
    ["19", "CLÍNICA", "Doenças do esôfago", "B"], ["19", "GO", "Sangramento uterino anormal, endometriose e infertilidade", "A"],
    ["20", "CLÍNICA", "Doenças clínicas do intestino", "B"], ["20", "CLÍNICA", "Doenças do estômago", "B"],
    ["21", "CLÍNICA", "Doenças cirúrgicas do intestino I", "A"], ["21", "GO", "Sangramentos na gravidez I", "B"],
    ["22", "GO", "Sangramentos na gravidez II e DHP", "B"], ["22", "CLÍNICA", "Doenças cirúrgicas do intestino II", "A"],
    ["23", "CLÍNICA", "Doença das vias biliares", "A"], ["23", "CLÍNICA", "Pancreatite e câncer de pâncreas", "A"],
    ["24", "CLÍNICA", "Hepatologia; hepatites virais", "C"], ["24", "CLÍNICA", "Cirrose e suas causas", "C"],
    ["25", "CLÍNICA", "Cirrose: complicações e hipertensão porta", "C"], ["25", "GO", "Climatério, distopia e incontinência", "A"],
    ["26", "CLÍNICA", "Arritmias I (taquiarritmias)", "B"], ["26", "PEDIATRIA", "Desnutrição e baixa estatura", "A"],
    ["27", "CLÍNICA", "Arritmias II (bradiarritmias) + PCR", "B"], ["27", "PEDIATRIA", "Imunização", "A"],
    ["28", "GO", "Doença das mamas e ovários", "A"], ["28", "CLÍNICA", "Insuficiência cardíaca", "B"],
    ["29", "CLÍNICA", "Valvopatias", "B"], ["29", "CLÍNICA", "HAS e crise hipertensiva", "B"],
    ["30", "PEDIATRIA", "Diarreia aguda e desidratação", "B"], ["30", "CLÍNICA", "Doença arterial coronariana: IAM e angina", "B"],
    ["31", "PREVENTIVA", "SUS I: histórico e legislação", "A"], ["31", "GO", "Lesões precursoras, câncer de colo e endométrio", "A"],
    ["32", "CLÍNICA", "Tireoide", "C"], ["32", "PREVENTIVA", "SUS II: atenção básica e financiamento", "A"],
    ["33", "PEDIATRIA", "Infecções respiratórias agudas I", "B"], ["33", "CLÍNICA", "Doenças da suprarrenal", "B"],
    ["34", "CLÍNICA", "Diabetes mellitus", "A"], ["34", "PEDIATRIA", "Infecções respiratórias agudas II", "B"],
    ["35", "GO", "Distúrbios hipertensivos da gestação, DM e gemelaridade", "A"], ["35", "CLÍNICA", "Asma e DPOC", "A"],
    ["36", "CLÍNICA", "Câncer de pulmão, TEP", "B"], ["36", "PEDIATRIA", "Nefrologia pediátrica", "A"],
    ["37", "CLÍNICA", "Pneumonia e complicações", "B"], ["37", "CLÍNICA", "Tuberculose", "B"],
    ["38", "CLÍNICA", "AIDS", "B"], ["38", "CLÍNICA", "Parasitoses intestinais", "C"],
    ["39", "CLÍNICA", "Endocardite infecciosa / meningite", "B"], ["39", "GO", "Sofrimento fetal, fórcipe e puerpério", "A"],
    ["40", "GO", "Infecções sexualmente transmissíveis", "A"], ["40", "CLÍNICA", "Síndromes febris", "B"],
    ["41", "CLÍNICA", "Neurologia I (cefaleias, epilepsias)", "A"], ["41", "CLÍNICA", "Neurologia II (AVE)", "B"],
    ["42", "PEDIATRIA", "Doenças exantemáticas", "A"], ["42", "CLÍNICA", "Neurologia III (demência, Parkinson)", "B"],
    ["43", "CIRURGIA", "Oftalmologia", "C"], ["43", "CLÍNICA", "Psiquiatria I", "B"], ["43", "CLÍNICA", "Psiquiatria II", "B"],
    ["44", "CIRURGIA", "Especialidade cirúrgica I", "A"], ["44", "CIRURGIA", "Especialidade cirúrgica II", "A"],
    ["45", "CLÍNICA", "Dermatologia I", "B"], ["45", "CLÍNICA", "Dermatologia II", "B"],
    ["46", "CIRURGIA", "Ortopedia I", "C"], ["46", "CIRURGIA", "Ortopedia II", "C"],
];
/* ---------- aulas bônus: [nome, ★USP-SP, ★Unifesp, semanaEstimada] ---------- */
const BONUS_PADRAO = {
    "01": [["Incongruência de gênero", 0, 0], ["Síndrome pré-menstrual e SDPM", 0, 0], ["Alport", 0, 0]],
    "03": [["Trauma cervical", 0, 0], ["Trauma abdominal: lesões específicas", 1, 1], ["Lesões de extremidades", 0, 0],
        ["Trauma diafragmático", 1, 2, 1], ["Lesão renal", 1, 1, 1], ["Trauma da coluna vertebral e raquimedular", 0, 2, 1]],
    "04": [["Hipernatremia", 0, 0], ["Aconselhamento genético pré-natal", 0, 0]],
    "05": [["Terapia de substituição renal: HD e DP", 0, 3], ["Terapia de substituição renal: transplante", 0, 0], ["Relação delta-delta", 0, 0]],
    "06": [["Outros indicadores e Censo 2022", 0, 0], ["Triagem neonatal", 3, 2], ["Exame físico neonatal", 0, 0]],
    "08": [["Testes estatísticos", 0, 3], ["Estudos descritivos e metanálise", 0, 0], ["Fases do ensaio clínico", 1, 0],
        ["Medidas de tendência central e dispersão", 0, 0], ["Verossimilhança e testes múltiplos", 0, 0], ["Curva ROC e ponto de corte", 0, 0],
        ["Câncer de rim", 0, 0], ["Câncer de bexiga", 0, 1], ["Câncer de testículo", 0, 0], ["Hipogonadismo masculino e testosterona", 0, 2], ["Disfunção erétil", 0, 0]],
    "09": [["Enterocolite necrosante", 0, 0], ["Neonatologia: miscelânea", 1, 0], ["Doenças do trato gastrointestinal (PED)", 0, 1, 1], ["AINEs e glicocorticoides", 0, 0]],
    "10": [["Fibromialgia", 0, 0], ["Artrite séptica", 2, 1], ["Anatomia da hipófise e hipotálamo", 0, 2, 1]],
    "11": [["REMIT", 0, 0], ["Suporte nutricional", 1, 0], ["Cirurgia plástica", 1, 2], ["Estudo do motor", 2, 0], ["Mecanismo de parto", 0, 0], ["Cesariana", 0, 0]],
    "12": [["Amiloidoses", 0, 0], ["Síndrome de Sjögren", 0, 0], ["Doença mista do tecido conjuntivo", 0, 0],
        ["Glossário de doenças infecciosas", 1, 0], ["Processo epidêmico", 3, 0]],
    "13": [["Saúde do trabalhador: saturnismo, hidrargirismo, benzenismo", 0, 0],
        ["Cirurgia pediátrica: gastrointestinal", 3, 3], ["Cirurgia pediátrica: geniturinário", 0, 1], ["Miopatias inflamatórias idiopáticas", 1, 0, 1]],
    "14": [["Alimentação complementar", 0, 0]],
    "15": [["Mielodisplasia", 0, 0], ["Anemia sideroblástica", 0, 0], ["Distúrbios puberais", 0, 0]],
    "16": [["Porfiria", 0, 0], ["Hemoglobinúria paroxística noturna", 0, 0], ["Talassemias", 0, 1]],
    "17": [["Anestesiologia", 3, 3], ["Fios de sutura", 0, 1], ["Profilaxia de TEP e TVP", 0, 0], ["Fístulas digestivas e deiscência", 3, 0, 1]],
    "18": [["Hemotransfusão", 1, 0], ["Hemofilias", 0, 0], ["Trombofilias", 0, 0],
        ["Hérnias: abordagem laparoscópica", 3, 0], ["Outras hérnias", 0, 0], ["Hérnias na infância", 0, 0]],
    "19": [["Perfuração esofágica (Boerhaave)", 0, 0], ["Esofagites", 0, 0], ["Infertilidade", 1, 2], ["Dismenorreia e pólipos endometriais", 1, 0]],
    "20": [["Colite pseudomembranosa", 0, 0], ["Síndrome do intestino irritável", 0, 0], ["Hemorragia digestiva alta", 1, 0],
        ["GIST", 0, 0], ["Linfoma gástrico", 0, 0], ["Síndrome de Zollinger-Ellison", 1, 0]],
    "21": [["Ingestão de corpo estranho", 1, 0]],
    "22": [["Hemorragia digestiva baixa", 0, 0], ["Tumores carcinoides", 0, 0], ["Tumores do apêndice", 0, 0], ["Câncer de canal anal", 0, 0]],
    "23": [["Neoplasias das vias biliares", 0, 0], ["Lesão iatrogênica da via biliar", 0, 0], ["Cistos de via biliar", 0, 0],
        ["Colangite esclerosante primária", 0, 0], ["Tumores neuroendócrinos do pâncreas", 0, 0], ["Neoplasias císticas do pâncreas", 0, 0]],
    "24": [["Insuficiência hepática aguda", 0, 0], ["Hepatite medicamentosa", 0, 0]],
    "25": [["Abscesso hepático bacteriano", 0, 0], ["Tumores hepáticos benignos", 0, 0], ["Tumores hepáticos malignos", 1, 0],
        ["Osteoporose", 1, 0], ["Fístulas genitais e bexiga dolorosa", 0, 0], ["Anatomia em GO: pelve e assoalho", 0, 0]],
    "26": [["Bloqueios de ramo", 0, 0], ["Carência de micronutrientes", 0, 0], ["Síndromes genéticas", 0, 0]],
    "27": [["Marca-passo: conceitos básicos", 1, 0], ["Marca-passo: funcionamento do definitivo", 1, 0], ["Síncope", 0, 0],
        ["Profilaxia para raiva", 0, 0], ["Profilaxia para tétano acidental", 0, 0]],
    "28": [["Choque: monitorização hemodinâmica e perfusional", 1, 1], ["Choque: tratamento", 1, 1], ["Choque em pediatria", 2, 0],
        ["Insuficiência cardíaca aguda", 0, 0], ["Hipertensão pulmonar", 0, 0], ["Cardiomiopatia dilatada", 0, 0],
        ["Cardiomiopatia hipertrófica", 0, 0], ["Cardiomiopatia restritiva", 0, 0], ["Takotsubo", 0, 0]],
    "30": [["Constipação na infância", 0, 1], ["Diarreia crônica", 0, 1], ["Complicações pós-IAM", 0, 1], ["Pericardiopatias", 1, 0]],
    "31": [["Receitas médicas", 0, 1], ["Decreto 7.508", 0, 1], ["Câncer de vulva", 0, 0], ["Síndrome do eutireoideo doente", 0, 1, 1]],
    "32": [["Método clínico centrado na pessoa", 2, 0], ["Método SOAP", 2, 0], ["Saúde suplementar", 2, 0, 1],
        ["Instrumentos de AB: tipos de família", 0, 0], ["Instrumentos de AB: ciclo de vida familiar", 0, 0],
        ["Instrumentos de AB: Apgar familiar, Practice e Firo", 0, 0], ["Escala de Coelho-Savassi", 0, 0], ["Genograma e ecomapa", 0, 0],
        ["Hipotireoidismo congênito", 0, 0]],
    "33": [["Rinite alérgica", 0, 0], ["Estridor crônico e corpo estranho", 0, 0], ["Epistaxe", 0, 0],
        ["Hipófise e hipotálamo", 0, 2], ["Síndromes endócrinas: coma mixedematoso", 0, 1, 1], ["Hiperparatireoidismo primário", 1, 0, 1]],
    "34": [["Hipoglicemia", 0, 0], ["Doença renal do diabetes", 0, 0], ["Retinopatia diabética", 0, 0],
        ["Neuropatia diabética e pé diabético", 0, 0], ["Dislipidemia", 0, 0], ["Fibrose cística", 0, 0]],
    "35": [["Ventilação mecânica", 3, 0], ["Capnografia", 3, 0], ["Síndrome do desconforto respiratório agudo", 3, 0],
        ["Insuficiência respiratória", 0, 1], ["USG de tórax", 0, 0], ["Provas de função pulmonar", 0, 0],
        ["Doenças intercorrentes na gestação", 3, 3]],
    "36": [["Nódulo pulmonar solitário", 0, 3], ["PALS / PCR na infância", 3, 0], ["Anafilaxia", 0, 2],
        ["Embolia gordurosa", 0, 0], ["Tumores do mediastino", 0, 0], ["Pneumopatias intersticiais difusas", 0, 0],
        ["Sarcoidose", 0, 0], ["Hemoptise", 0, 0], ["Cardiopatias congênitas", 0, 0], ["Hipertensão arterial na infância", 0, 0]],
    "37": [["Derrame pleural", 1, 1], ["Influenza", 0, 0], ["Aspergilose", 0, 0], ["Histoplasmose", 0, 0], ["Paracoccidioidomicose", 0, 0]],
    "38": [["HIV na infância", 0, 0], ["HTLV", 0, 0], ["Citomegalovírus", 0, 0], ["Esquistossomose", 0, 0],
        ["Toxoplasmose", 0, 0], ["Acidente por animais peçonhentos", 0, 0]],
    "39": [["Sepse e choque séptico", 1, 1], ["Meningoencefalite herpética", 1, 0], ["Abscesso cerebral", 1, 0],
        ["Infecção relacionada a cateter", 0, 0], ["ITU", 0, 0], ["Distúrbios do humor e tromboembolismo", 3, 3]],
    "40": [["Febre tifoide", 0, 0], ["Malária", 0, 0], ["Febre maculosa brasileira", 0, 0], ["Covid-19", 0, 0],
        ["Febre do Oropouche", 0, 0], ["Doença de Chagas", 0, 0], ["Leishmaniose visceral", 0, 0]],
    "41": [["Cuidados paliativos", 3, 1], ["Coma", 2, 0], ["Hipertensão intracraniana", 2, 0],
        ["Hipertermia maligna", 0, 1], ["Doenças da placa motora", 0, 1], ["Distrofias musculares", 0, 0],
        ["Hérnia de disco", 0, 0], ["Transtornos do neurodesenvolvimento", 0, 0]],
    "42": [["Prevenção de acidentes e maus-tratos na infância", 0, 3], ["Erros inatos da imunidade", 1, 0],
        ["Febre sem sinais de localização", 0, 0], ["Tumores abdominais na infância", 0, 0],
        ["Trombose venosa cerebral", 0, 0], ["Ataque isquêmico transitório", 0, 0], ["Tumores do SNC", 0, 0], ["Vertigem", 0, 0]],
    "43": [["Intoxicações exógenas", 0, 1], ["Crise aguda de glaucoma", 0, 1, 1], ["Suicídio", 0, 0]],
    "44": [["Cirurgia de cabeça e pescoço", 1, 0], ["Cisto pilonidal", 0, 0]],
    "45": [["Herpes-zóster", 1, 0], ["Piodermites", 1, 0], ["Acne vulgar", 0, 0], ["Mpox", 0, 0], ["Angioedema hereditário", 0, 0]],
    "46": [["Doenças periarticulares", 0, 1, 1]],
};
/* ---------- curso ativo ----------
   Sem curso importado, vale o MEDCURSO 2026 acima, com os ids de sempre ("b0", "x01_0"...).
   Um curso importado traz o próprio cronograma e ids com prefixo próprio, para não se confundir
   com o progresso do curso anterior (no histórico, nas metas adiadas e na associação do Anki).
   curso = { id, nome, inicio, crono: [[semana, área, tema, trilha]], bonus: { semana: [[nome, ★USP, ★Unifesp, extra]] } } */
let CRONO = CRONO_PADRAO, BONUS = BONUS_PADRAO, PREFIXO = "";
const ordemDe = (crono) => [...new Set(crono.map((c) => Number(c[0])))].sort((a, b) => a - b);
let ORDEM_SEMANAS = ordemDe(CRONO);
const cronoDe = (curso) => (curso && Array.isArray(curso.crono) && curso.crono.length ? curso.crono : CRONO_PADRAO);
const bonusDe = (curso) => (curso && Array.isArray(curso.crono) && curso.crono.length ? curso.bonus || {} : BONUS_PADRAO);
const prefixoDe = (curso) => (curso && Array.isArray(curso.crono) && curso.crono.length ? curso.id + "_" : "");
function ativarCurso(curso) {
    CRONO = cronoDe(curso);
    BONUS = bonusDe(curso);
    PREFIXO = prefixoDe(curso);
    ORDEM_SEMANAS = ordemDe(CRONO);
    return curso || null;
}
const nomeDoCurso = (curso) => (curso && curso.nome) || "MEDCURSO 2026";
const DEFAULT_CFG = {
    dataProva: "2027-11-28", nomeProva: "Unifesp (data provisória)",
    pontosSemana: 40, tetoAdiado: 0.30, janelaRedistribuicao: 3,
    maxRevisoes: 6, maxBonus: 3,
    fimCronograma: "2026-11-20", // última aula do extensivo
    fimPrimario: "2026-12-06", // fim do planejamento em carga cheia
    fimReduzido: "2027-01-10", // até aqui, carga reduzida
    reducao: 0.33,
    semanaAtual: 38, semanaBaseSeg: "2026-09-19", // semana do extensivo e o sábado em que ela começou
    pendentesForcados: [], // nenhuma aula anterior em aberto
    // aula assistida, questões e revisões pendentes ("semana" ou "semana|área")
    somenteAulas: ["33|PEDIATRIA", "34|PEDIATRIA", "35", "36", "37"],
    bancaFoco: "ambas", incluirBaixaPrioridade: true, semanasAdiamentoBonus: 4,
    ankiMapa: {}, ankiAuto: true,
    provisorio: true,
    // capacidade por dia: minutos que cada ponto representa e os blocos do internato (null = pontos fixos por semana)
    minPorPonto: 18,
    internato: null, // { inicio: "AAAA-MM-DD", blocos: [{ id, nome, perfil, semanas }], perfis: { id: {...} } }
};
const KEY = "estudos:v9";
const load = async (k, f) => { try {
    const r = localStorage.getItem(k);
    return r ? JSON.parse(r) : f;
}
catch {
    return f;
} };
const save = async (k, v) => { try {
    localStorage.setItem(k, JSON.stringify(v));
}
catch { } };
const lsGet = (k) => { try {
    return localStorage.getItem(k);
}
catch {
    return null;
} };
const lsSet = (k, v) => { try {
    localStorage.setItem(k, v);
}
catch { } };
const inicioSemana = (n, cfg, hoje) => addDays(hoje, -7 * (cfg.semanaAtual - n));
function seed(cfg, hoje) {
    const soAula = cfg.somenteAulas || [];
    return CRONO.map(([semana, area, tema, tier], i) => {
        const n = Number(semana);
        const forcado = cfg.pendentesForcados.includes(semana + "|" + area);
        let etapa = 0, dataAula = null;
        if (forcado) {
            etapa = 0; // nem a aula foi vista
        }
        else if (soAula.includes(semana) || soAula.includes(semana + "|" + area)) {
            dataAula = inicioSemana(n, cfg, hoje);
            etapa = 1; // aula vista, questões pendentes
        }
        else if (n < cfg.semanaAtual) {
            dataAula = inicioSemana(n, cfg, hoje);
            let ult = 0;
            for (let k = 1; k <= 6; k++)
                if (diffDays(dataAula, hoje) >= ESCADA[k].dias)
                    ult = k;
            etapa = Math.min(ult + 1, CONCLUIDO);
        }
        return { id: PREFIXO + "b" + i, semana, area, tema, tier, etapa, dataAula };
    });
}
// semanas do curso, em ordem (ORDEM_SEMANAS, junto do curso ativo; a base do MEDCURSO 2026 não tem a 07)
// posição na lista; uma semana ausente (a 07) conta como a próxima que existe
const indiceSemana = (n) => { const i = ORDEM_SEMANAS.findIndex((x) => x >= Number(n)); return i < 0 ? ORDEM_SEMANAS.length - 1 : i; };
const semanaDepoisDe = (n, passos) => {
    const i = indiceSemana(n), j = i + passos - (ORDEM_SEMANAS[i] === Number(n) || passos <= 0 ? 0 : 1);
    return ORDEM_SEMANAS[Math.min(ORDEM_SEMANAS.length - 1, Math.max(0, j))];
};
const seedBonus = (tabela = BONUS, prefixo = PREFIXO) => {
    const out = [];
    Object.entries(tabela).forEach(([semana, l]) => l.forEach(([nome, usp, uni, est], j) => out.push({ id: prefixo + "x" + semana + "_" + j, semana, nome, usp, uni, extra: !!est, feito: false })));
    return out;
};
// avança um tema até depois da etapa "ate", guardando o estado anterior de cada etapa pulada
function avancarBloco(b, ate, hoje) {
    if (b.etapa > ate)
        return b;
    const hist = { ...(b.hist || {}) };
    for (let e = b.etapa; e <= ate; e++)
        hist[e] = { u: b.dataUltima || null, a: b.dataAula || null };
    return { ...b, etapa: Math.min(ate + 1, CONCLUIDO), dataAula: b.dataAula || hoje, dataUltima: hoje, hist };
}
// volta um tema para a etapa "et", restaurando as datas que ele tinha antes de concluí-la
function voltarBloco(b, et) {
    if (b.etapa <= et)
        return b;
    const hist = { ...(b.hist || {}) }, h = hist[et];
    Object.keys(hist).forEach((k) => { if (Number(k) >= et)
        delete hist[k]; });
    return h ? { ...b, etapa: et, dataUltima: h.u, dataAula: h.a, hist } : { ...b, etapa: et, hist };
}
const pesoBonus = (b, cfg) => cfg.bancaFoco === "usp" ? b.usp : cfg.bancaFoco === "unifesp" ? b.uni : Math.max(b.usp, b.uni);
/* ============================================================
   INTERNATO — capacidade em minutos por dia
   Cada bloco do internato tem um perfil (minutos num dia comum, em dia de plantão, no
   pós-plantão e na folga). A escala do mês marca os dias: pd = plantão diurno, pn = plantão
   noturno ou de 24 h (o dia seguinte vira pós-plantão), fo = folga, se = sem estudo.
   Enquanto a escala de um mês não sai, o app desconta os plantões esperados do perfil e
   planeja com folga de segurança. A meta da semana continua em pontos: minutos ÷ minPorPonto.
   ============================================================ */
const PERFIS_PADRAO = {
    ambulatorio: { nome: "Ambulatório", util: 180, folga: 240, plantao: 30, pos: 90, plantoesSemana: 0 },
    enfermaria: { nome: "Enfermaria", util: 120, folga: 240, plantao: 30, pos: 60, plantoesSemana: 1 },
    uti: { nome: "UTI ou pronto-socorro", util: 60, folga: 240, plantao: 20, pos: 45, plantoesSemana: 1 },
    leve: { nome: "Férias ou estágio leve", util: 300, folga: 300, plantao: 30, pos: 90, plantoesSemana: 0 },
};
const MARGEM_SEM_ESCALA = 0.8;
const MARCAS = { pd: "Plantão diurno", pn: "Plantão noturno ou 24 h", fo: "Folga", se: "Sem estudo" };
const SEQUENCIA_MARCAS = ["", "pd", "pn", "fo", "se"];
const TIPO_DIA = { util: "Dia comum", fds: "Fim de semana", pd: "Plantão diurno", pn: "Plantão noturno ou 24 h",
    pos: "Pós-plantão", fo: "Folga", se: "Sem estudo", fixo: "Capacidade fixa" };
const perfisDe = (cfg) => {
    const proprios = (cfg.internato && cfg.internato.perfis) || {}, out = {};
    [...new Set([...Object.keys(PERFIS_PADRAO), ...Object.keys(proprios)])]
        .forEach((k) => { out[k] = { ...(PERFIS_PADRAO[k] || PERFIS_PADRAO.enfermaria), ...(proprios[k] || {}) }; });
    return out;
};
// Calendário do 6º ano da EPM/Unifesp 2027 (matriz dos dois blocos, 1º e 2º semestres). Cada rodízio lista o grupo
// de cada ciclo; os rodízios de meio ciclo trazem [1ª metade, 2ª metade] com o subgrupo. O perfil de carga é uma
// estimativa inicial (pronto-socorro e UTI pesados; enfermarias médios), para ajustar em Dados › Internato.
const UNIFESP_2027 = {
    inicio: "2027-01-04",
    // [início, início da 2ª metade, fim]
    ciclos: [["2027-01-04", "2027-01-18", "2027-01-31"], ["2027-02-01", "2027-02-19", "2027-03-07"], ["2027-03-08", "2027-03-22", "2027-04-04"],
        ["2027-04-05", "2027-04-19", "2027-05-02"], ["2027-05-03", "2027-05-17", "2027-05-30"],
        ["2027-06-07", "2027-06-21", "2027-07-04"], ["2027-07-05", "2027-07-19", "2027-08-01"], ["2027-08-02", "2027-08-16", "2027-08-29"],
        ["2027-08-30", "2027-09-20", "2027-10-03"], ["2027-10-04", "2027-10-18", "2027-10-31"]],
    ferias: ["2027-05-31", "2027-06-06"],
    rodizios: [
        ["Anestesiologia, Dor e Medicina Intensiva", "uti", "AEDCB" + "FJIHG"],
        ["Emergências Cirúrgicas e Atendimento Pré-Hospitalar", "uti", "BAEDC" + "GFJIH"],
        ["Atenção Integral ao Idoso (Geriatria e Cuidados Paliativos)", "enfermaria", "CBAED" + "HGFJI"],
        ["Emergências Clínicas", "uti", "DCBAE" + "IHGFJ"],
        ["Emergências Cardiovasculares", "uti", "E1E2 D1D2 C1C2 B1B2 A1A2 J1J2 I1I2 H1H2 G1G2 F1F2"],
        ["Pronto-Socorro de Neurologia", "uti", "E2E1 D2D1 C2C1 B2B1 A2A1 J2J1 I2I1 H2H1 G2G1 F2F1"],
        ["Emergências Ortopédicas e Traumatológicas", "uti", "F1F2 J1J2 I1I2 H1H2 G1G2 A1A2 E1E2 D1D2 C1C2 B1B2"],
        ["Neurocirurgia", "enfermaria", "F2F1 J2J1 I2I1 H2H1 G2G1 A2A1 E2E1 D2D1 C2C1 B2B1"],
        ["Emergências Pediátricas", "uti", "GFJIH" + "BAEDC"],
        ["Enfermaria de Pediatria", "enfermaria", "HGFJI" + "CBAED"],
        ["Pediatria Neonatal", "enfermaria", "IHGFJ" + "DCBAE"],
        ["Obstetrícia", "enfermaria", "JIHGF" + "EDCBA"],
    ],
};
// blocos do internato de um grupo (A a J) e subgrupo (1 ou 2), em ordem, com as férias de junho
function blocosUnifesp2027(grupo, sub) {
    const g = String(grupo).toUpperCase(), sg = g + sub, dias = (a, b) => diffDays(a, b) + 1, out = [];
    const add = (nome, perfil, ini, fim) => out.push({ id: "u" + out.length, nome, perfil, semanas: dias(ini, fim) / 7, ini });
    UNIFESP_2027.ciclos.forEach(([ini, meio, fim], c) => {
        if (c === 5)
            add("Férias", "leve", UNIFESP_2027.ferias[0], UNIFESP_2027.ferias[1]);
        UNIFESP_2027.rodizios.forEach(([nome, perfil, seq]) => {
            if (seq.includes(" ")) {
                const [m1, m2] = [seq.split(" ")[c].slice(0, 2), seq.split(" ")[c].slice(2)];
                if (m1 === sg)
                    add(nome, perfil, ini, addDays(meio, -1));
                if (m2 === sg)
                    add(nome, perfil, meio, fim);
            }
            else if (seq[c] === g)
                add(nome, perfil, ini, fim);
        });
    });
    return out.sort((a, b) => (a.ini < b.ini ? -1 : 1)).map(({ ini, ...b }) => b);
}
// blocos com as datas calculadas: cada um começa no dia seguinte ao fim do anterior
function blocosInternato(cfg) {
    const it = cfg.internato;
    if (!it || !it.inicio || !Array.isArray(it.blocos))
        return [];
    let d = it.inicio;
    return it.blocos.map((b) => {
        const dias = Math.max(1, Math.round((Number(b.semanas) || 1) * 7));
        const ini = d, fim = addDays(d, dias - 1);
        d = addDays(fim, 1);
        // tempo de estudo do roteiro do rodízio (campo estudo do arquivo de roteiros), se houver
        const r = roteiroDe({ nome: b.nome }, ROTEIROS_VIGENTES || ROTEIROS_EMBUTIDOS);
        return { ...b, ini, fim, ...(r && r.estudo ? { estudo: r.estudo } : {}) };
    });
}
/* Roteiro de cada rodízio (horários, aulas, entregas, frequência, avaliação, avisos), a partir dos documentos da
   disciplina. Não muda os minutos de estudo: é a agenda e as regras do bloco no cartão "Rodízio" da aba Semana.
   Desde a 2.9.1 os roteiros vêm do arquivo roteiros/roteiros.json do repositório, lido ao abrir o app (e ao voltar a
   ele), sem versão nova; a última cópia válida fica no aparelho para usar sem rede, e ROTEIROS (abaixo) é a reserva
   embutida. O bloco é reconhecido pelo nome (casa, sem acentos), então vale para qualquer grupo. Campos, todos
   opcionais menos id e casa:
     semana: { 1..5, 0, 6: { fixos: [[hora, o quê, onde?]], aula? } }   (dia da semana; 1 = segunda)
     semHorario, depois, fds: textos   ·   avisos, confirmar: [textos]   ·   frequencia: texto
     avaliacao: { itens: [[nome, peso]], texto }   ·   aulas: { titulo?, itens: [nome ou [id, nome]] }
     entregas: um ou vários { id?, titulo, dia (dias corridos desde o início do bloco), ajuda?, itens: [[id, nome]] }
     secoes: [{ titulo, itens: [textos] }]   (qualquer outra informação, sem mudar o app)
   O que foi marcado fica em cfg["entrega|<data do início>|<id>"] (entregas e aulas), uma chave por item, para dois
   aparelhos não se sobrescreverem; ids estáveis mantêm as marcas quando o arquivo é corrigido.
   O repositório é público: sem e-mails nem nomes de professores aqui nem no arquivo. */
const ROTEIROS = [{
        id: "neurocirurgia",
        casa: "neurocirurgia",
        semana: {
            1: { fixos: [["07h50", "Reunião científica", "Anf. 6º andar"], ["", "Evolução na enfermaria, depois da reunião"]], aula: "TCE grave" },
            2: { fixos: [["07h30", "Evolução na enfermaria, após a visita"], ["08h30", "Reunião do Tumor", "Anf. 6º andar"]], aula: "HSA espontânea" },
            3: { fixos: [["08h00", "Evolução na enfermaria"], ["08h30", "Reunião da Vascular", "Anf. 6º andar"],
                    ["10h30", "Centro de Habilidades: exame neurológico e politrauma", "3º andar, Ed. Octávio de Carvalho"]], aula: "Pressão intracraniana" },
            4: { fixos: [["07h30", "Evolução na enfermaria, após a visita"], ["08h30", "Discussão de casos"]], aula: "TCE leve" },
            5: { fixos: [["08h00", "Discussão de casos", "Anf. 6º andar"]], aula: "Gliomas de baixo grau" },
        },
        depois: "Depois: metade do grupo na cirurgia, metade no PS.",
        fds: "Evolução diária na enfermaria. A folha de frequência inclui o fim de semana; horário não informado.",
        avisos: ["Assinar a folha de frequência todos os dias (entrada e saída)."],
        entregas: { titulo: "Questões da Neurocirurgia", dia: 4, ajuda: "Último dia da primeira semana; entendido como sexta-feira, confirme com a disciplina.",
            itens: [["tce-grave", "TCE grave"], ["hsa", "HSA espontânea"], ["pic", "Pressão intracraniana"], ["tce-leve", "TCE leve"],
                ["glioma", "Gliomas de baixo grau"], ["envio", "Respostas enviadas por e-mail"]] },
    }];
const semAcento = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const idDe = (s) => semAcento(s).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);
// confere o arquivo de roteiros e devolve a lista (normalizada) ou lança um erro com o motivo; campos desconhecidos são
// ignorados (um arquivo de versão futura continua valendo no que o app conhece)
function validarRoteiros(d) {
    const erro = (m) => { throw new Error(m); };
    const txt = (x, onde, max = 600) => { if (typeof x !== "string" || !x.trim() || x.length > max)
        erro(`${onde}: texto vazio ou longo demais`); return x.trim(); };
    const txtOpc = (x, onde, max) => (x === undefined || x === null || x === "" ? undefined : txt(x, onde, max));
    const lista = (x, onde, max = 60) => { if (!Array.isArray(x) || x.length > max)
        erro(`${onde}: lista esperada (até ${max})`); return x; };
    if (!d || typeof d !== "object" || d.formato !== "roteiros-estudos")
        erro("formato desconhecido");
    if (d.versao !== 1)
        erro("versão do formato não suportada");
    const ids = new Set();
    const roteiros = lista(d.roteiros, "roteiros").map((r, k) => {
        const onde = `roteiro ${k + 1}`;
        if (!r || typeof r !== "object")
            erro(`${onde}: inválido`);
        const id = txt(r.id, `${onde}: id`, 60);
        if (!/^[a-z0-9-]+$/.test(id) || ids.has(id))
            erro(`${onde}: id inválido ou repetido (${id})`);
        ids.add(id);
        const o = { id, casa: semAcento(txt(r.casa, `${id}: casa`, 80)) };
        ["titulo", "semHorario", "depois", "fds", "frequencia"].forEach((c) => { const v = txtOpc(r[c], `${id}: ${c}`, 1200); if (v)
            o[c] = v; });
        ["avisos", "confirmar"].forEach((c) => { if (r[c] !== undefined)
            o[c] = lista(r[c], `${id}: ${c}`).map((x, i) => txt(x, `${id}: ${c} ${i + 1}`)); });
        if (r.semana !== undefined) {
            if (!r.semana || typeof r.semana !== "object" || Array.isArray(r.semana))
                erro(`${id}: semana inválida`);
            o.semana = {};
            Object.entries(r.semana).forEach(([dia, v]) => {
                if (!/^[0-6]$/.test(dia) || !v || typeof v !== "object")
                    erro(`${id}: semana, dia ${dia} inválido`);
                o.semana[dia] = { fixos: lista(v.fixos || [], `${id}: semana ${dia}`, 20).map((f, i) => {
                        const l = lista(f, `${id}: semana ${dia}, linha ${i + 1}`, 3);
                        return [txtOpc(l[0], "hora", 20) || "", txt(l[1], `${id}: semana ${dia}, linha ${i + 1}`), txtOpc(l[2], "onde", 200)];
                    }) };
                const aula = txtOpc(v.aula, `${id}: semana ${dia}, aula`);
                if (aula)
                    o.semana[dia].aula = aula;
            });
        }
        if (r.avaliacao !== undefined) {
            const v = r.avaliacao || {};
            o.avaliacao = { itens: lista(v.itens || [], `${id}: avaliação`, 20).map((x, i) => { const l = lista(x, `${id}: avaliação ${i + 1}`, 2); return [txt(l[0], "nome", 200), txtOpc(l[1], "peso", 40) || ""]; }),
                texto: txtOpc(v.texto, `${id}: avaliação, texto`, 1200) };
        }
        const itemIds = new Set();
        const item = (x, i, onde) => {
            const [iid, nome] = Array.isArray(x) ? [txt(x[0], `${onde} ${i + 1}: id`, 60), txt(x[1], `${onde} ${i + 1}`)] : [idDe(x), txt(x, `${onde} ${i + 1}`)];
            if (!/^[a-z0-9-]+$/.test(iid) || itemIds.has(iid))
                erro(`${onde}: id de item inválido ou repetido (${iid})`);
            itemIds.add(iid);
            return [iid, nome];
        };
        if (r.aulas !== undefined)
            o.aulas = { titulo: txtOpc((r.aulas || {}).titulo, `${id}: aulas, título`, 200), itens: lista((r.aulas || {}).itens, `${id}: aulas`).map((x, i) => item(x, i, `${id}: aula`)) };
        if (r.entregas !== undefined) {
            const ls = Array.isArray(r.entregas) ? lista(r.entregas, `${id}: entregas`, 10) : [r.entregas];
            o.entregas = ls.map((e, k2) => {
                if (!e || typeof e !== "object")
                    erro(`${id}: entrega ${k2 + 1} inválida`);
                const dia = Number(e.dia);
                if (!Number.isInteger(dia) || dia < 0 || dia > 120)
                    erro(`${id}: entrega ${k2 + 1}, dia inválido`);
                return { titulo: txt(e.titulo, `${id}: entrega ${k2 + 1}, título`, 200), dia, ajuda: txtOpc(e.ajuda, `${id}: entrega ${k2 + 1}, ajuda`, 1200),
                    itens: lista(e.itens, `${id}: entrega ${k2 + 1}, itens`).map((x, i) => item(x, i, `${id}: entrega ${k2 + 1}, item`)) };
            });
        }
        if (r.estudo !== undefined) {
            // tempo livre para estudar: { semana: { dia: minutos ou { min, extra, motivo } }, dias: { dia do bloco: idem },
            // plantoesSemana, nota }
            const e = r.estudo;
            if (!e || typeof e !== "object" || Array.isArray(e))
                erro(`${id}: estudo inválido`);
            const reg = (v, onde) => {
                const x = typeof v === "number" ? { min: v } : v;
                if (!x || typeof x !== "object")
                    erro(`${onde}: inválido`);
                const out = {};
                if (x.min !== undefined) {
                    if (!Number.isFinite(x.min) || x.min < 0 || x.min > 900)
                        erro(`${onde}: min entre 0 e 900`);
                    out.min = Math.round(x.min);
                }
                if (x.extra !== undefined) {
                    if (!Number.isFinite(x.extra) || x.extra < -600 || x.extra > 600)
                        erro(`${onde}: extra entre -600 e 600`);
                    out.extra = Math.round(x.extra);
                }
                if (out.min === undefined && out.extra === undefined)
                    erro(`${onde}: falta min ou extra`);
                const m = txtOpc(x.motivo, `${onde}: motivo`, 120);
                if (m)
                    out.motivo = m;
                return out;
            };
            o.estudo = {};
            if (e.semana !== undefined) {
                o.estudo.semana = {};
                Object.entries(e.semana || {}).forEach(([k, v]) => { if (!/^[0-6]$/.test(k))
                    erro(`${id}: estudo, dia da semana ${k}`); o.estudo.semana[k] = reg(v, `${id}: estudo, dia ${k}`); });
            }
            if (e.dias !== undefined) {
                o.estudo.dias = {};
                Object.entries(e.dias || {}).forEach(([k, v]) => { if (!/^\d{1,3}$/.test(k) || Number(k) > 365)
                    erro(`${id}: estudo, dia do bloco ${k}`); o.estudo.dias[k] = reg(v, `${id}: estudo, dia do bloco ${k}`); });
            }
            if (e.plantoesSemana !== undefined) {
                if (!Number.isFinite(e.plantoesSemana) || e.plantoesSemana < 0 || e.plantoesSemana > 7)
                    erro(`${id}: estudo, plantoesSemana entre 0 e 7`);
                o.estudo.plantoesSemana = e.plantoesSemana;
            }
            const n = txtOpc(e.nota, `${id}: estudo, nota`, 600);
            if (n)
                o.estudo.nota = n;
        }
        if (r.secoes !== undefined)
            o.secoes = lista(r.secoes, `${id}: seções`, 20).map((s, i) => ({ titulo: txt((s || {}).titulo, `${id}: seção ${i + 1}`, 200),
                itens: lista((s || {}).itens, `${id}: seção ${i + 1}, itens`).map((x, k3) => txt(x, `${id}: seção ${i + 1}, item ${k3 + 1}`, 1200)) }));
        return o;
    });
    return { roteiros, atualizadoEm: typeof d.atualizadoEm === "string" ? d.atualizadoEm.slice(0, 25) : "" };
}
// reserva embutida, normalizada pelo mesmo caminho do arquivo
const ROTEIROS_EMBUTIDOS = validarRoteiros({ formato: "roteiros-estudos", versao: 1, roteiros: ROTEIROS }).roteiros;
// lista efetiva: os do arquivo, mais os embutidos que o arquivo não trouxer (pelo id)
const juntarRoteiros = (doArquivo) => [...doArquivo, ...ROTEIROS_EMBUTIDOS.filter((r) => !doArquivo.some((x) => x.id === r.id))];
const CHAVE_ROTEIROS = "estudos:roteiros";
// o que já está no aparelho: a última cópia válida do arquivo, ou só a reserva embutida
function roteirosGuardados() {
    try {
        const g = JSON.parse(localStorage.getItem(CHAVE_ROTEIROS) || "null");
        if (g && g.dados) {
            const v = validarRoteiros(g.dados);
            return { lista: juntarRoteiros(v.roteiros), fonte: "guardado", atualizadoEm: v.atualizadoEm, recebidoEm: g.recebidoEm || 0 };
        }
    }
    catch { /* cópia estragada: fica a reserva */ }
    return { lista: ROTEIROS_EMBUTIDOS, fonte: "embutido", atualizadoEm: "", recebidoEm: 0 };
}
// busca o arquivo na rede; válido, guarda e devolve; inválido, devolve só o erro (o app segue com o que tinha); sem rede, null
async function buscarRoteiros() {
    let r;
    try {
        r = await fetch("./roteiros/roteiros.json?t=" + Date.now(), { cache: "no-store" });
    }
    catch {
        return null;
    }
    if (!r.ok)
        return r.status === 404 ? null : { erro: `arquivo indisponível (HTTP ${r.status})` };
    try {
        const texto = await r.text();
        if (texto.length > 300000)
            throw new Error("arquivo grande demais");
        const dados = JSON.parse(texto), v = validarRoteiros(dados), recebidoEm = Date.now();
        try {
            localStorage.setItem(CHAVE_ROTEIROS, JSON.stringify({ dados, recebidoEm }));
        }
        catch { /* sem espaço: vale só nesta abertura */ }
        return { lista: juntarRoteiros(v.roteiros), fonte: "rede", atualizadoEm: v.atualizadoEm, recebidoEm };
    }
    catch (e) {
        return { erro: e.message || "arquivo inválido" };
    }
}
// roteiros em vigor (os do arquivo ou a reserva) e a assinatura do tempo de estudo deles: o App define ao receber o
// arquivo; os cálculos de minutos (blocosInternato → infoDia) usam a lista, e a assinatura entra nas chaves de memória
let ROTEIROS_VIGENTES = null, ASSIN_ESTUDO = "";
function definirRoteirosVigentes(lista) {
    ROTEIROS_VIGENTES = lista || null;
    ASSIN_ESTUDO = (lista || []).filter((r) => r.estudo).map((r) => r.id + "=" + estavel([r.casa, r.estudo])).join("|");
    return ASSIN_ESTUDO;
}
const roteiroDe = (bloco, lista = ROTEIROS_EMBUTIDOS) => { const n = semAcento(bloco && bloco.nome); return lista.find((r) => r.casa && n.includes(r.casa)) || null; };
const chaveEntrega = (bloco, id) => `entrega|${bloco.ini}|${id}`;
// bloco com roteiro em andamento e, se faltar até 14 dias, o próximo com roteiro (também durante um bloco em andamento)
function rodiziosAtuais(cfg, hoje, lista = ROTEIROS_EMBUTIDOS) {
    const l = blocosInternato(cfg), out = [];
    const agora = l.find((b) => b.ini <= hoje && hoje <= b.fim);
    if (agora && roteiroDe(agora, lista))
        out.push({ bloco: agora, roteiro: roteiroDe(agora, lista), faltam: 0 });
    const prox = l.find((x) => x.ini > hoje && diffDays(hoje, x.ini) <= 14 && roteiroDe(x, lista));
    if (prox)
        out.push({ bloco: prox, roteiro: roteiroDe(prox, lista), faltam: diffDays(hoje, prox.ini) });
    return out;
}
const mesConfirmado = (escala, data) => !!(escala && escala[data.slice(0, 7)]);
// minutos disponíveis num dia e o motivo
function infoDia(data, cfg, escala = {}, blocosInt = blocosInternato(cfg)) {
    const marca = escala[data] || "", anterior = escala[addDays(data, -1)];
    const bl = blocosInt.find((b) => b.ini <= data && data <= b.fim) || null;
    if (!bl) {
        // fora do internato: os pontos fixos da semana, divididos igualmente pelos 7 dias
        const base = (cfg.pontosSemana * cfg.minPorPonto) / 7;
        return { data, min: marca === "se" ? 0 : base, tipo: marca === "se" ? "se" : "fixo", marca, bloco: null, provisorio: false };
    }
    const p = perfisDe(cfg)[bl.perfil] || PERFIS_PADRAO.enfermaria;
    const dow = parse(data).getDay(), fds = dow === 0 || dow === 6;
    let tipo, min;
    if (marca === "se") {
        tipo = "se";
        min = 0;
    }
    else if (marca === "pd" || marca === "pn") {
        tipo = marca;
        min = p.plantao;
    }
    else if (marca === "fo") {
        tipo = "fo";
        min = p.folga;
    }
    else if (anterior === "pn") {
        tipo = "pos";
        min = p.pos;
    }
    else {
        tipo = fds ? "fds" : "util";
        min = fds ? p.folga : p.util;
    }
    // roteiro do rodízio (sem marca na escala, que sempre vale mais): minutos do dia (min) e/ou acréscimo certo (extra,
    // ex.: tarde livre), por dia do bloco ou por dia da semana
    const e = bl.estudo;
    let extra = 0, roteiro = null;
    if (e && !marca && (tipo === "util" || tipo === "fds")) {
        const r = (e.dias && e.dias[diffDays(bl.ini, data)]) || (e.semana && e.semana[dow]);
        if (r) {
            if (r.min !== undefined)
                min = r.min;
            extra = r.extra || 0;
            roteiro = r.motivo || "pelo roteiro do rodízio";
        }
    }
    const plantoesSem = e && e.plantoesSemana !== undefined ? e.plantoesSemana : p.plantoesSemana;
    let provisorio = false;
    if (!marca && tipo !== "pos" && !mesConfirmado(escala, data) && plantoesSem > 0) {
        // escala ainda não saiu: desconta, espalhado pela semana, o que os plantões esperados tiram (o dia e o pós)
        const perda = (plantoesSem * Math.max(0, 2 * p.util - p.plantao - p.pos)) / 7;
        min = Math.max(0, (min - perda) * MARGEM_SEM_ESCALA);
        provisorio = true;
    }
    // o acréscimo do roteiro é tempo certo: entra depois da margem da escala
    min = Math.max(0, min + extra);
    return { data, min: Math.round(min), tipo, marca, bloco: bl, provisorio, ...(roteiro ? { roteiro } : {}) };
}
// minutos por dia de flashcards fora das revisões do plano (cartões do app ligados). Saem do tempo de cada dia, na meta
// da semana e no plano do dia, para as duas medirem a mesma coisa e a carga do dia (plano + flashcards) caber no tempo
// dele. Desde a 2.9.2 também fora do internato: os pontos fixos da semana passam a ser o tempo total de estudo.
const flashPorDia = (cfg) => { const cc = typeof cfgCartoes === "function" ? cfgCartoes(cfg) : {}; return cc.ativo ? Math.max(0, Number(cc.minutosForaDoPlano) || 0) : 0; };
// arredonda uma lista de minutos sem perder o total (a soma dos arredondados = o total arredondado)
const repartir = (vals) => { let acc = 0, ant = 0; return vals.map((v) => { acc += v; const r = Math.round(acc + 1e-9), out = r - ant; ant = r; return out; }); };
// os 7 dias de uma semana (sábado a sexta), o tempo de cada um para os itens do plano e a capacidade em pontos.
// A capacidade nunca passa da soma dos dias (pontos × min/ponto ≤ minutos), e o plano do dia usa esses mesmos minutos:
// assim a meta da semana sempre cabe nos dias e o plano dos dias soma a meta da semana.
function capacidadeSemana(seg, cfg, escala = {}, blocosInt = blocosInternato(cfg)) {
    const dias = Array.from({ length: 7 }, (_, i) => infoDia(addDays(seg, i), cfg, escala, blocosInt));
    const f = fatorCarga(seg, cfg), fl = flashPorDia(cfg), mpp = Math.max(1, cfg.minPorPonto);
    // sem internato nem marcas na semana: a capacidade fixa, espalhada igualmente pelos 7 dias
    const fixa = dias.every((d) => !d.bloco && !d.marca);
    const capFixa = Math.max(3, Math.round(cfg.pontosSemana * f));
    // total: o tempo de estudo de cada dia (na semana fixa, os pontos da semana em minutos)
    const total = fixa ? repartir(dias.map(() => (capFixa * mpp) / 7)) : repartir(dias.map((d) => d.min * f));
    // os flashcards fora das revisões saem de todo dia com tempo (internato ou não): a carga do dia cabe no tempo dele
    const flashDia = total.map((t) => (t > 0 ? Math.min(t, fl) : 0));
    const plano = total.map((t, i) => t - flashDia[i]);
    const minutos = plano.reduce((s, x) => s + x, 0);
    const cap = fixa && !fl ? capFixa : Math.floor(minutos / mpp + 1e-9);
    return { dias, cap, f, fixa, total, plano, flashDia, flash: fl, flashDesc: flashDia.some((x) => x > 0), minutos,
        provisoria: dias.some((d) => d.provisorio) };
}
const minutosItem = (it, cfg) => Math.round((it.peso || 0) * cfg.minPorPonto);
// tempo já feito na semana em andamento: hojeMin, os minutos feitos hoje (itens concluídos hoje, sem as partes de dias
// anteriores, e partes feitas hoje); partes, os minutos já feitos de cada item ainda aberto (de qualquer dia)
function tempoFeito(reg, cfg, hoje) {
    const s = reg || {}, feitos = new Set(s.feitos || []), quando = s.dia || {}, parcial = s.parcial || {};
    const parteAntes = (id) => Object.entries(parcial[id] || {}).reduce((a, [d, m]) => a + (d !== hoje ? Number(m) || 0 : 0), 0);
    const abertos = Object.keys(parcial).filter((id) => !feitos.has(id));
    const hojeMin = (s.planejados || []).filter((p) => feitos.has(p.id) && quando[p.id] === hoje)
        .reduce((a, p) => a + Math.max(0, Math.round((p.peso || 0) * cfg.minPorPonto) - parteAntes(p.id)), 0)
        + abertos.reduce((a, id) => a + (Number((parcial[id] || {})[hoje]) || 0), 0);
    const partes = {};
    abertos.forEach((id) => { const m = Object.values(parcial[id] || {}).reduce((x, v) => x + (Number(v) || 0), 0); if (m > 0)
        partes[id] = m; });
    return { hojeMin, partes };
}
// Plano do dia: distribui o que falta da meta da semana pelos dias que restam, sem passar dos minutos de cada um.
// Cada item vai para o primeiro dia em que cabe; as questões pós-aula, nunca antes da própria aula. Item maior que o
// tempo livre de qualquer dia (uma aula de 1 h 30 em dias de 1 h 09) é dividido em partes pelos dias seguintes, para
// o plano do dia somar exatamente a meta da semana. Só o que não cabe na soma dos dias fica como excedente (na última
// parte do item, ou no último dia). Hoje desconta o que já foi feito hoje, inclusive partes de itens divididos.
// reserva: minutos de flashcards previstos por dia (fora das revisões do plano), descontados do tempo de cada dia
function planoDosDias(sem, cfg, escala, hoje, regSemana) {
    if (!sem)
        return [];
    const blocosInt = blocosInternato(cfg);
    const fim = addDays(sem.seg, 6), c = capacidadeSemana(sem.seg, cfg, escala, blocosInt);
    const s = regSemana || { planejados: [], feitos: [], dia: {} };
    const feitos = new Set(s.feitos || []), parcial = s.parcial || {};
    // partes já feitas de um item dividido (minutos, por data): o que foi feito antes de hoje não conta no dia de hoje
    const parteFeita = (id) => Object.values(parcial[id] || {}).reduce((a, m) => a + (Number(m) || 0), 0);
    const feitoHoje = tempoFeito(s, cfg, hoje).hojeMin;
    const dias = [];
    for (let d = hoje < sem.seg ? sem.seg : hoje; d <= fim; d = addDays(d, 1)) {
        // cap: minutos do dia para os itens do plano (já sem os flashcards, nos dias do internato); total: o tempo do dia
        const i = diffDays(sem.seg, d), cap = c.plano[i];
        dias.push({ ...c.dias[i], cap, total: c.total[i], flash: c.flashDia[i], livre: d === hoje ? cap - feitoHoje : cap,
            feitoHoje: d === hoje ? feitoHoje : 0, itens: [] });
    }
    if (!dias.length)
        return dias;
    // PARTE_MIN: menor parte que vale dividir; abaixo disso, o resto vai junto da última parte (o dia passa no máximo
    // 9 min do tempo dele, sem marcar excedente), em vez de virar uma "parte" de 3 min
    const PARTE_MIN = 10;
    const pend = sem.itens.filter((it) => !feitos.has(it.id)).map((it0) => {
        const feito = parteFeita(it0.id), it = feito > 0 ? { ...it0, feitoParcial: feito } : it0;
        return [it, Math.max(0, minutosItem(it, cfg) - feito)];
    });
    // seq = false: cada item vai inteiro no primeiro dia em que cabe e só é dividido se não couber inteiro em nenhum.
    // seq = true: os itens enchem os dias em ordem, divididos na virada do dia (sobras < 10 min só se forem precisas).
    // A segunda forma é usada quando a primeira deixa excedente mesmo cabendo tudo na soma dos dias (as questões só
    // podem vir depois da aula, e a primeira pode ter posto a aula num dia adiante, deixando tempo antes sem uso).
    const alocar = (seq) => {
        const ds = dias.map((d) => ({ ...d, itens: [], extra: 0 })), diaDoItem = new Map();
        let folga = ds.reduce((s, d) => s + Math.max(0, d.livre), 0) - pend.reduce((s, [, m]) => s + m, 0), ptr = 0;
        pend.forEach(([it, m]) => {
            // questões da aula desta semana: no mesmo dia da aula (ou da última parte dela) ou depois
            const aula = it.tipo === "questoes" && it.etapaItem === 1 ? diaDoItem.get(it.blocoId + ":0") : undefined;
            const de = Math.max(aula === undefined ? 0 : aula, seq ? ptr : 0);
            const partes = [];
            let resta = m, excedeEm = -1;
            const parteEm = (i) => partes.find(([q]) => q === i);
            const livreEm = (i) => ds[i].livre - (parteEm(i) || [0, 0])[1]; // o que o dia ainda tem, fora este item
            const toleranciaEm = (i) => Math.max(0, PARTE_MIN - 1 - ds[i].extra); // quanto o dia ainda pode passar
            const por = (i, usa) => { const p = parteEm(i); if (p)
                p[1] += usa;
            else
                partes.push([i, usa]); resta -= usa; };
            const k = m === 0 ? de : seq ? -1 : ds.findIndex((x, i) => i >= de && x.livre >= m);
            if (k >= 0)
                por(k, m);
            else if (seq) {
                // em ordem, na virada do dia; sobra < 10 min no fim de um dia só é usada se não houver folga para pulá-la
                for (let i = de; i < ds.length && resta > 0; i++) {
                    const L = Math.max(0, livreEm(i)), usa = Math.min(resta, L);
                    if (usa <= 0)
                        continue;
                    if (usa < PARTE_MIN && usa < resta && folga >= L) {
                        folga -= L;
                        ds[i].livre -= L;
                        continue;
                    }
                    por(i, usa);
                }
            }
            else {
                // não cabe inteiro em dia nenhum: em partes de pelo menos 10 min (ou o que falta), pelos dias com tempo
                for (let i = de; i < ds.length && resta > 0; i++) {
                    const usa = Math.min(resta, Math.max(0, livreEm(i)));
                    if (usa >= PARTE_MIN || (usa > 0 && usa === resta))
                        por(i, usa);
                }
            }
            // ainda falta: os dias podem passar até 9 min do tempo deles (cada um, uma vez), em vez de picar o item em
            // partes de poucos minutos; o resto pequeno vai junto da última parte
            if (resta > 0 && resta < PARTE_MIN && partes.length) {
                const j = Math.max(...partes.map(([q]) => q));
                if (toleranciaEm(j) >= resta) {
                    ds[j].extra += resta;
                    por(j, resta);
                }
            }
            for (let i = de; i < ds.length && resta > 0; i++) {
                const L = Math.max(0, livreEm(i)), usa = Math.min(resta, L + toleranciaEm(i));
                if (usa >= PARTE_MIN || (usa > 0 && (parteEm(i) || usa === resta))) {
                    ds[i].extra += Math.max(0, usa - L);
                    por(i, usa);
                }
            }
            // e só então as sobras pequenas, antes de marcar excedente
            for (let i = de; i < ds.length && resta > 0; i++) {
                const usa = Math.min(resta, Math.max(0, livreEm(i)));
                if (usa > 0)
                    por(i, usa);
            }
            if (resta > 0) {
                // nem somando os dias cabe: o resto fica como excedente na última parte (ou, sem parte, no último dia), para o
                // dia de hoje mostrar só o que cabe nele
                const j = partes.length ? Math.max(...partes.map(([q]) => q)) : ds.length - 1;
                por(j, resta);
                excedeEm = j;
            }
            partes.sort((x, y) => x[0] - y[0]);
            partes.forEach(([i, usa], n) => {
                ds[i].itens.push({ ...it, minutos: usa, excede: excedeEm === i, ...(partes.length > 1 ? { parte: n + 1, partes: partes.length, total: m } : {}) });
                ds[i].livre -= usa;
            });
            const ult = partes[partes.length - 1][0];
            diaDoItem.set(it.id, ult);
            if (seq)
                ptr = ds[ult].livre > 0 ? ult : ult + 1;
        });
        return ds;
    };
    const excesso = (ds) => ds.reduce((s, d) => s + d.itens.reduce((a, i) => a + (i.excede ? i.minutos : 0), 0), 0);
    let res = alocar(false);
    if (excesso(res) > 0) {
        const alt = alocar(true);
        if (excesso(alt) < excesso(res))
            res = alt;
    }
    return res;
}
/* ============================================================
   MOTOR — capacidade em pontos, alocação semanal
   ============================================================ */
function fatorCarga(seg, cfg) {
    if (seg < cfg.fimPrimario)
        return 1;
    if (seg < cfg.fimReduzido)
        return 1 - cfg.reducao;
    return 1;
}
// vencimento de uma etapa: os marcos da escada contam a partir da aula ("Revisão 4 meses" = 4 meses depois da
// aula); se a etapa anterior foi feita com atraso, a seguinte espera um intervalo mínimo depois dela
function vencimento(b, e, hoje) {
    const aula = b.dataAula || b.dataUltima || hoje, ult = b.dataUltima || aula;
    const marco = addDays(aula, ESCADA[e].dias), minimo = addDays(ult, e >= 3 ? 7 : 1);
    return e <= 1 ? marco : (marco > minimo ? marco : minimo);
}
// jaFeito: pontos e quantidades já cumpridos na semana atual, que continuam ocupando a capacidade dela
// manter: assuntos que você escolheu manter na semana atual (entram nela logo depois das aulas da semana)
function construir(blocos, bonus, cfg, hoje, adiados, fora = new Set(), bonusAdiado = {}, jaFeito = null, manter = null, escala = {}) {
    const seg0 = sabado(hoje);
    const nAdi = (id) => adiados[id] || 0;
    const blocosInt = blocosInternato(cfg);
    // curso que ainda não começou: a semana 1 cai na semana do início, não na atual
    const espera = cfg.semanaBaseSeg && cfg.semanaBaseSeg > seg0 ? Math.round(diffDays(seg0, cfg.semanaBaseSeg) / 7) : 0;
    const aulas = [], questoes = [], revisoes = [];
    const mk = (b, e, extra) => ({ ...b, id: b.id + ":" + e, blocoId: b.id, etapaItem: e,
        rotulo: ESCADA[e].nome, questoes: qEtapa(b.tier, e), ...extra });
    blocos.forEach((b) => {
        if (b.etapa >= CONCLUIDO)
            return;
        if (b.etapa === 0) {
            // a aula e as suas questões entram juntas na mesma semana
            aulas.push(mk(b, 0, { tipo: "aula", peso: PESO.aula, ordem: Number(b.semana), questoes: 0,
                atrasada: Number(b.semana) < cfg.semanaAtual,
                par: mk(b, 1, { tipo: "questoes", peso: PESO.questoes, adiado: nAdi(b.id + ":1"), comAula: true }) }));
        }
        else {
            const p = ESCADA[b.etapa];
            const venc = vencimento(b, b.etapa, hoje);
            const it = mk(b, b.etapa, { venc, atraso: Math.max(0, diffDays(venc, hoje)) });
            if (p.tipo === "questoes")
                questoes.push({ ...it, tipo: "questoes", peso: PESO.questoes });
            else
                revisoes.push({ ...it, tipo: "revisao", peso: PESO.revisao });
        }
    });
    const bns = bonus.filter((x) => !x.feito && (cfg.incluirBaixaPrioridade || pesoBonus(x, cfg) >= 2))
        .map((x) => {
        const e = pesoBonus(x, cfg);
        return { ...x, tipo: "bonus", peso: PESO.bonus, tema: x.nome, area: "CLÍNICA", estrelas: e, baixa: e <= 1,
            rotulo: e >= 2 ? "Aula bônus " + "★".repeat(e) : "Aula bônus · baixa prioridade" };
    })
        .sort((a, b) => b.estrelas - a.estrelas || Number(a.semana) - Number(b.semana));
    const marcar = (l) => l.map((i) => ({ ...i, adiado: nAdi(i.id) }));
    const todos = [...marcar(aulas), ...marcar(questoes), ...marcar(revisoes), ...marcar(bns)];
    const adiada = todos.filter((i) => i.adiado > 0).sort((a, b) => b.adiado - a.adiado || b.peso - a.peso);
    const rest = todos.filter((i) => i.adiado === 0);
    const fAulas = rest.filter((i) => i.tipo === "aula").sort((a, b) => (b.atrasada - a.atrasada) || a.ordem - b.ordem);
    const fQuest = rest.filter((i) => i.tipo === "questoes").sort((a, b) => a.venc.localeCompare(b.venc));
    const fRev = rest.filter((i) => i.tipo === "revisao").sort((a, b) => a.venc.localeCompare(b.venc));
    const fBonus = rest.filter((i) => i.tipo === "bonus");
    // cada aula pertence à sua semana do extensivo; as pendentes de semanas anteriores caem na semana 0
    const idxSemana = indiceSemana;
    const baseIdx = idxSemana(cfg.semanaAtual);
    const alvoDaAula = (b) => Math.max(0, idxSemana(b.semana) - baseIdx) + espera;
    const semanas = [];
    const bucket = (i) => {
        while (semanas.length <= i) {
            const seg = addDays(seg0, 7 * semanas.length);
            const c = capacidadeSemana(seg, cfg, escala, blocosInt), f = c.f;
            semanas.push({ seg, cap: c.cap, fator: f, minutos: c.minutos, plano: c.plano, provisoria: c.provisoria, fixa: c.fixa, flash: c.flash, flashDesc: c.flashDesc,
                maxRev: Math.max(1, Math.round(cfg.maxRevisoes * f)), maxBns: Math.max(1, Math.round(cfg.maxBonus * f)),
                itens: [], pontos: 0, pAdi: 0, nRev: 0, nBns: 0 });
        }
        return semanas[i];
    };
    const s0 = bucket(0);
    if (jaFeito) {
        s0.pontos = jaFeito.pontos;
        s0.nRev = jaFeito.nRev;
        s0.nBns = jaFeito.nBns;
        s0.feito = jaFeito.pontos;
        // 2.9.2: a semana em andamento conta só o tempo dos dias que restam (de hoje em diante, menos o já feito hoje), mais
        // o já feito: dias que passaram sem estudo não seguram na meta o que já não cabe nos dias seguintes. Nunca acima da
        // capacidade da semana. As partes já feitas dos itens começados contam a favor deles (ver 1º-c).
        if (jaFeito.hojeMin !== undefined) {
            const k = Math.max(0, Math.min(7, diffDays(seg0, hoje)));
            s0.capCheia = s0.cap;
            s0.restaMin = Math.max(0, s0.plano.slice(k).reduce((a, x) => a + x, 0) - jaFeito.hojeMin);
            s0.cap = Math.min(s0.capCheia, jaFeito.pontos + Math.floor(s0.restaMin / Math.max(1, cfg.minPorPonto) + 1e-9));
        }
    }
    const semanaDe = (data) => Math.max(0, Math.floor(diffDays(seg0, sabado(data)) / 7));
    const colocar = (it, i, adi, fixavel = podeFixar(it)) => {
        const b = bucket(i);
        const { par, ...limpo } = it;
        b.itens.push({ ...limpo, seg: b.seg, fixavel, fixado: fixados.has(it.id) });
        b.pontos += it.peso;
        if (adi)
            b.pAdi += it.peso;
        if (it.tipo === "revisao")
            b.nRev++;
        if (it.tipo === "bonus")
            b.nBns++;
        return i;
    };
    // semana sem nenhum minuto (só dias sem estudo) não recebe nada; as aulas da própria semana entram mesmo assim.
    // O item só entra se couber inteiro na capacidade (2.9.2: antes, o primeiro item de uma semana vazia entrava mesmo
    // maior que ela, e a meta passava do tempo dos dias)
    const cabe = (b, it, adi) => b.cap > 0 && b.pontos + it.peso <= b.cap + 0.01
        // metas adiadas: até o teto da semana, mas sempre ao menos uma (uma aula de 5 pts nunca fica sem lugar)
        && (!adi || b.pAdi === 0 || b.pAdi + it.peso <= b.cap * cfg.tetoAdiado + 0.01)
        && (it.tipo !== "revisao" || b.nRev < b.maxRev) && (it.tipo !== "bonus" || b.nBns < b.maxBns);
    const LIMITE = 400;
    const por = (it, iMin, adi, fixavel) => {
        for (let i = iMin; i < iMin + LIMITE; i++)
            if (cabe(bucket(i), it, adi))
                return colocar(it, i, adi, fixavel);
        // nenhuma semana tem capacidade para o item inteiro (todas menores que ele): a primeira semana vazia com tempo
        for (let i = iMin; i < semanas.length; i++) {
            const b = semanas[i];
            if (b.cap > 0 && !b.itens.length && b.pontos === 0)
                return colocar(it, i, adi, fixavel);
        }
        return colocar(it, iMin, adi, fixavel);
    };
    const janela = Math.max(1, cfg.janelaRedistribuicao);
    // questões pós-aula nunca aparecem antes da semana da própria aula, mesmo que ela tenha sido vista antes
    // bônus trocada só volta a partir da data escolhida, inclusive quando também estava entre as adiadas
    const voltaBonus = (it) => {
        const ate = it.tipo === "bonus" && bonusAdiado[it.id];
        return ate ? Math.max(0, Math.ceil(diffDays(seg0, ate) / 7)) : 0;
    };
    // num curso importado, a bônus só entra a partir da semana em que é liberada (no MEDCURSO 2026, já todas liberadas)
    const liberacao = (it) => (PREFIXO && it.tipo === "bonus" ? alvoDaAula(it) : 0);
    const min0 = (it) => Math.max(fora.has(it.id) ? 1 : 0, voltaBonus(it), liberacao(it), it.tipo === "questoes" && it.etapaItem === 1 ? alvoDaAula(it) : 0);
    // pode ser mantido na semana atual: não é aula de semana futura (essas já têm semana), nem questões
    // antes da aula, nem bônus que você trocou. Questões de uma aula ainda não vista dependem dela (ver pares).
    const aulaDoPar = new Map(aulas.map((a) => [a.par.id, a]));
    const podeFixar = (it) => !fora.has(it.id) && !(it.tipo === "aula" && alvoDaAula(it) > 0) && liberacao(it) === 0
        && voltaBonus(it) === 0 && !(it.tipo === "questoes" && it.etapaItem === 1 && alvoDaAula(it) > 0)
        && (!aulaDoPar.has(it.id) || podeFixar(aulaDoPar.get(it.id)));
    const fixados = new Set();
    // A aula de uma semana do extensivo nunca sai da sua semana: entra primeiro e reserva os pontos dela.
    // Pendências e revisões é que escorrem para as semanas seguintes.
    const fixar = (it, i) => colocar(it, i, false);
    const naPropriaSemana = (a) => idxSemana(a.semana) - baseIdx >= 0;
    const pares = []; // [questões, semana mínima] — nunca antes da semana da própria aula
    // 1º) as aulas de cada semana ocupam o seu lugar e reservam os pontos delas
    [...fAulas, ...adiada.filter((it) => it.tipo === "aula")].filter(naPropriaSemana)
        .forEach((a) => { const i = fixar(a, Math.max(min0(a), alvoDaAula(a))); if (a.par)
        pares.push([a.par, i]); });
    // 1º-b) o que você escolheu manter nesta semana entra já, antes das demais pendências (mesmo acima dos limites)
    // mantidos não entram na cota de metas adiadas: a sua escolha não tira da semana outras pendências da semana
    // passada que já estavam nela; quem cede espaço é o que tem menos prioridade (bônus, questões ainda no prazo)
    const fixaAgora = (it) => { fixados.add(it.id); return colocar(it, 0, false, true); };
    if (manter && manter.size) {
        // manter as questões de uma aula atrasada ainda não vista leva a aula junto (questões nunca vêm antes dela)
        todos.filter((it) => (manter.has(it.id) || (it.par && manter.has(it.par.id))) && podeFixar(it)
            && !(it.tipo === "aula" && naPropriaSemana(it)))
            .forEach((it) => { fixaAgora(it); if (it.par)
            pares.push([it.par, 0]); });
        pares.forEach(([q, iAula]) => { if (iAula === 0 && manter.has(q.id) && podeFixar(q))
            fixaAgora(q); });
    }
    const postos = new Set(); // já colocados antes da hora (itens começados, 1º-c)
    const livre = (it) => !fixados.has(it.id) && !postos.has(it.id);
    // 1º-c) semana em andamento: um item começado (partes já feitas) só precisa do que falta dele. As partes contam a favor
    // do tempo que resta, e os começados entram antes das demais pendências, se couberem (senão, sem crédito)
    if (s0.restaMin !== undefined) {
        const partes = (jaFeito && jaFeito.partes) || {}, mpp = Math.max(1, cfg.minPorPonto);
        const capCom = (c) => Math.min(s0.capCheia, s0.feito + Math.floor((s0.restaMin + c) / mpp + 1e-9));
        let credito = s0.itens.reduce((a, i) => a + (partes[i.id] || 0), 0); // aulas da semana e mantidos já começados
        s0.cap = capCom(credito);
        const jaPostos = new Set(semanas.flatMap((s) => s.itens.map((x) => x.id))); // aulas da semana já têm lugar
        todos.filter((i) => partes[i.id] && livre(i) && min0(i) === 0 && !jaPostos.has(i.id))
            .sort((x, y) => partes[y.id] - partes[x.id]).forEach((i) => {
            const cap = capCom(credito + partes[i.id]);
            if (s0.pontos + i.peso > cap + 0.01 || (i.tipo === "revisao" && s0.nRev >= s0.maxRev) || (i.tipo === "bonus" && s0.nBns >= s0.maxBns))
                return;
            credito += partes[i.id];
            s0.cap = cap;
            postos.add(i.id);
            colocar(i, 0, i.adiado > 0);
            if (i.par)
                pares.push([i.par, 0]);
        });
    }
    // 2º) aulas atrasadas de semanas anteriores, que disputam espaço como as demais pendências
    [...adiada.filter((it) => it.tipo === "aula" && !naPropriaSemana(it)), ...fAulas.filter((a) => !naPropriaSemana(a))]
        .filter(livre).forEach((a) => { const i = por(a, min0(a), !!a.adiado); if (a.par)
        pares.push([a.par, i]); });
    // 3º) revisões e questões já vencidas vêm antes do que ainda nem foi visto
    fRev.filter(livre).forEach((r) => por(r, Math.max(min0(r), r.venc <= hoje ? 0 : semanaDe(r.venc)), false));
    fQuest.filter(livre).forEach((q) => por(q, Math.max(min0(q), q.venc <= hoje ? 0 : semanaDe(q.venc)), false));
    adiada.filter((it) => it.tipo !== "aula")
        .forEach((it, k) => { if (livre(it))
        por(it, Math.max(min0(it), k % janela), true); });
    // 4º) as questões das aulas novas, a partir da semana em que a aula acontece
    pares.filter(([q]) => livre(q)).forEach(([q, iAula]) => por(q, Math.max(min0(q), iAula), q.adiado > 0));
    fBonus.filter(livre).forEach((b) => por(b, min0(b), false));
    if (s0.capCheia !== undefined && s0.cap < s0.capCheia)
        s0.capSemana = s0.capCheia;
    const ordem = { aula: 0, questoes: 1, revisao: 2, bonus: 3 };
    semanas.forEach((s) => s.itens.sort((a, b) => b.adiado - a.adiado || ordem[a.tipo] - ordem[b.tipo]
        || Number(a.semana) - Number(b.semana)));
    let terminoAulas = seg0;
    semanas.forEach((s) => { if (s.itens.some((x) => x.tipo === "aula"))
        terminoAulas = addDays(s.seg, 6); });
    return { semanas, aulas: fAulas.concat(adiada.filter((a) => a.tipo === "aula")), terminoAulas,
        atrasadas: todos.filter((r) => (r.tipo === "questoes" || r.tipo === "revisao") && (r.atraso > 0 || r.adiado > 0)).length,
        totalAdiadas: adiada.length };
}
/* ============================================================
   SINCRONIZAÇÃO — Firebase (Firestore)
   O app funciona sempre no aparelho. Com o Firebase configurado e
   login feito, cada alteração vira eventos (ver Sync, abaixo).
   ============================================================ */
const FB_VER = "13.3.0"; // atualizado na 3.0 (era 10.14.1); trocar aqui e em sw.js (FB)
const FB_URL = (m) => `https://www.gstatic.com/firebasejs/${FB_VER}/firebase-${m}.js`;
// estado persistido -> formato da nuvem
function paraNuvem(st) {
    const blocos = {};
    st.blocos.forEach((b) => { blocos[b.id] = { etapa: b.etapa, dataAula: b.dataAula || null, dataUltima: b.dataUltima || null, hist: b.hist || {} }; });
    const bonus = {};
    st.bonus.forEach((x) => { bonus[x.id] = !!x.feito; });
    // o curso importado vai como texto: o Firestore não aceita listas dentro de listas, e assim ele é sempre
    // substituído inteiro (mesclar dois cronogramas não faz sentido)
    return { cfg: st.cfg, blocos, bonus, registro: st.registro, adiados: st.adiados, excluidos: st.excluidos,
        anki: st.anki || {}, bonusAdiado: st.bonusAdiado || {}, escala: st.escala || {}, questoes: st.questoes || {},
        curso: st.curso ? JSON.stringify(st.curso) : null };
}
const lerCurso = (v) => {
    if (!v)
        return null;
    if (typeof v === "object")
        return v;
    try {
        const c = JSON.parse(v);
        return c && Array.isArray(c.crono) && c.crono.length ? c : null;
    }
    catch {
        return null;
    }
};
// formato da nuvem -> estado do app (o cronograma vem do curso gravado ou, sem ele, do código)
function daNuvem(d) {
    const cfg = { ...DEFAULT_CFG, ...(d.cfg || {}) };
    const curso = lerCurso(d.curso), px = prefixoDe(curso);
    const rb = d.blocos || {};
    const blocos = cronoDe(curso).map(([semana, area, tema, tier], i) => {
        const id = px + "b" + i, r = rb[id] || {};
        return { id, semana, area, tema, tier, etapa: r.etapa ?? 0, dataAula: r.dataAula ?? null, dataUltima: r.dataUltima ?? null, hist: r.hist || {} };
    });
    const rx = d.bonus || {};
    const bonus = seedBonus(bonusDe(curso), px).map((x) => ({ ...x, feito: !!rx[x.id] }));
    const registro = {};
    Object.entries(d.registro || {}).forEach(([k, r]) => {
        registro[k] = { planejados: r.planejados || [], feitos: r.feitos || [], fechada: !!r.fechada, auto: r.auto || {}, manual: r.manual || {},
            dia: r.dia || {} };
        if (r.parcial && Object.keys(r.parcial).length)
            registro[k].parcial = r.parcial;
        BANDEIRAS.forEach((f) => { if (r[f] !== undefined)
            registro[k][f] = r[f]; });
        if (Array.isArray(r.manter))
            registro[k].manter = r.manter;
    });
    return { cfg, blocos, bonus, registro, adiados: d.adiados || {}, excluidos: d.excluidos || {},
        anki: d.anki || {}, bonusAdiado: d.bonusAdiado || {}, escala: d.escala || {}, questoes: d.questoes || {}, curso };
}
// comparação independente da ordem das chaves (a nuvem devolve os campos em outra ordem)
const estavel = (v) => v && typeof v === "object"
    ? (Array.isArray(v) ? "[" + v.map(estavel).join(",") + "]"
        : "{" + Object.keys(v).sort().filter((k) => v[k] !== undefined).map((k) => JSON.stringify(k) + ":" + estavel(v[k])).join(",") + "}")
    : JSON.stringify(v === undefined ? null : v);
const igual = (a, b) => estavel(a) === estavel(b);
// marcas simples de cada semana do registro (meta0: pontos da meta quando a semana começou)
const BANDEIRAS = ["bonusPerguntado", "revisar", "manterPerguntado", "meta0"];
// mapas id → valor dentro de cada semana (dia: data em que foi feito; parcial: { data: minutos } de partes já feitas)
const MAPAS_REGISTRO = ["auto", "manual", "dia", "parcial"];
const VAZIO_NUVEM = { cfg: {}, blocos: {}, bonus: {}, registro: {}, adiados: {}, excluidos: {}, anki: {}, bonusAdiado: {},
    escala: {}, questoes: {}, curso: null };
/* ============================================================
   SINCRONIZAÇÃO POR EVENTOS (2.2)
   Cada alteração do plano vira eventos imutáveis, um por campo ("caminho"), com o horário de um relógio
   híbrido: milissegundos que nunca andam para trás e acompanham o maior horário já visto em outro aparelho.
   Cada aparelho grava só os próprios documentos (plano_eventos/aparelho_AAAA-MM-DD), então nenhum
   sobrescreve o outro. O plano é, em cada caminho, o valor do evento mais recente (horário; empate pelo
   aparelho): a ordem de chegada não importa e reaplicar não muda nada, então todos os aparelhos chegam ao
   mesmo resultado, com ou sem internet no meio. Desfazer é só mais um evento.
   O documento único das versões anteriores (estado/app) entra como eventos com o horário da última gravação
   dele, uma vez, e o que uma versão antiga ainda gravar lá entra do mesmo jeito (_processarLegado).
   ============================================================ */
const chaveDe = (p) => JSON.stringify(p);
// eventos [caminho, valor] entre dois estados no formato da nuvem; valor undefined = apagar
// Mesmas regras de antes: semanas do registro, blocos, bônus e contagens do Anki não somem por ausência (ids de
// outro curso continuam guardados); os conjuntos (feitos, excluídos) vão elemento a elemento.
function eventosDe(ant, nov) {
    const A = ant || VAZIO_NUVEM, N = nov || VAZIO_NUVEM, out = [];
    // o que não mudou costuma ser o mesmo objeto (o estado do app é imutável): comparação por referência primeiro
    const mudou = (p, va, vb) => { if (va !== vb && !igual(va, vb))
        out.push([p, vb]); };
    const mapa = (p, va = {}, vb = {}, apaga = true) => { if (va !== vb)
        Object.keys(apaga ? { ...va, ...vb } : vb).forEach((k) => mudou([...p, k], va[k], vb[k])); };
    ["cfg", "adiados", "bonusAdiado", "escala", "questoes"].forEach((m) => mapa([m], A[m] || {}, N[m] || {}));
    ["bonus", "anki"].forEach((m) => mapa([m], A[m] || {}, N[m] || {}, false));
    Object.keys(N.blocos || {}).forEach((id) => {
        const a = (A.blocos || {})[id] || {}, b = N.blocos[id] || {};
        ["etapa", "dataAula", "dataUltima"].forEach((f) => mudou(["blocos", id, f], a[f], b[f]));
        mapa(["blocos", id, "hist"], a.hist || {}, b.hist || {});
    });
    mudou(["curso"], A.curso ?? null, N.curso ?? null);
    Object.keys(N.excluidos || {}).forEach((k) => {
        const a = new Set((A.excluidos || {})[k] || []);
        (N.excluidos[k] || []).forEach((x) => { if (!a.has(x))
            out.push([["excluidos", k, x], true]); });
    });
    Object.keys(N.registro || {}).forEach((k) => {
        if ((A.registro || {})[k] === N.registro[k])
            return;
        const a = (A.registro || {})[k] || {}, b = N.registro[k] || {};
        mudou(["registro", k, "planejados"], a.planejados, b.planejados || []);
        mudou(["registro", k, "fechada"], a.fechada, !!b.fechada);
        mudou(["registro", k, "manter"], a.manter || [], b.manter || []);
        BANDEIRAS.forEach((f) => { if (b[f] !== undefined)
            mudou(["registro", k, f], a[f], b[f]); });
        MAPAS_REGISTRO.forEach((m) => mapa(["registro", k, m], a[m] || {}, b[m] || {}));
        const fa = new Set(a.feitos || []), fb = new Set(b.feitos || []);
        fb.forEach((id) => { if (!fa.has(id))
            out.push([["registro", k, "feitos", id], true]); });
        fa.forEach((id) => { if (!fb.has(id))
            out.push([["registro", k, "feitos", id], undefined]); });
    });
    return out;
}
// registros (caminho → { v: valor em JSON, ou ausente se apagado; t: horário; a: aparelho }) → formato da nuvem
// Os conjuntos viram listas na ordem dos eventos, para que todos os aparelhos montem a mesma lista.
function materializar(registros) {
    var _a, _b, _c, _d, _e, _f;
    const d = { cfg: {}, blocos: {}, bonus: {}, registro: {}, adiados: {}, excluidos: {}, anki: {}, bonusAdiado: {}, escala: {}, questoes: {}, curso: null };
    const vivos = [];
    registros.forEach((r, k) => { if (r.v !== undefined)
        vivos.push([k, r]); });
    vivos.sort((x, y) => x[1].t - y[1].t || (x[1].a < y[1].a ? -1 : x[1].a > y[1].a ? 1 : x[0] < y[0] ? -1 : 1));
    for (const [k, r] of vivos) {
        let p, v;
        try {
            p = JSON.parse(k);
            v = JSON.parse(r.v);
        }
        catch {
            continue;
        }
        const raiz = p[0];
        if (raiz === "curso") {
            d.curso = v;
            continue;
        }
        if (!(raiz in d) || p.length < 2)
            continue; // caminho de uma versão mais nova: fica guardado, sem uso aqui
        if (raiz === "excluidos") {
            if (p.length === 3)
                ((_a = d.excluidos)[_b = p[1]] || (_a[_b] = [])).push(p[2]);
            continue;
        }
        if (raiz === "registro") {
            const w = ((_c = d.registro)[_d = p[1]] || (_c[_d] = { planejados: [], feitos: [], fechada: false, auto: {}, manual: {}, dia: {} }));
            if (p[2] === "feitos") {
                if (p.length === 4)
                    w.feitos.push(p[3]);
            }
            else if (p.length === 4)
                (w[p[2]] && typeof w[p[2]] === "object" ? w[p[2]] : (w[p[2]] = {}))[p[3]] = v;
            else if (p.length === 3)
                w[p[2]] = v;
            continue;
        }
        if (raiz === "blocos") {
            const b = ((_e = d.blocos)[_f = p[1]] || (_e[_f] = { hist: {} }));
            if (p[2] === "hist") {
                if (p.length === 4)
                    b.hist[p[3]] = v;
            }
            else if (p.length === 3)
                b[p[2]] = v;
            continue;
        }
        if (p.length === 2)
            d[raiz][p[1]] = v;
    }
    return d;
}
// o evento vale se for mais novo que o registro (horário; empate pelo aparelho)
const vence = (e, r) => !r || e.t > r.t || (e.t === r.t && e.a > r.a);
// relógio híbrido: nunca repete nem volta, e acompanha o maior horário visto (com teto de 7 dias à frente,
// para um relógio muito adiantado em outro aparelho não arrastar todos)
const Relogio = {
    _k: "estudos:plano-relogio", _u: null,
    get ultimo() { if (this._u === null)
        this._u = Number(lsGet(this._k) || 0); return this._u; },
    agora() { const t = Math.max(Date.now(), this.ultimo + 1); this._u = t; lsSet(this._k, String(t)); return t; },
    ver(t) { if (t > this.ultimo && t < Date.now() + 7 * 864e5) {
        this._u = t;
        lsSet(this._k, String(t));
    } },
};
// registros e eventos ainda não enviados, no aparelho (IndexedDB), por conta
const BancoPlano = {
    _db: null,
    abrir() {
        if (!this._db)
            this._db = new Promise((ok, erro) => {
                const r = indexedDB.open("estudos-plano", 1);
                r.onupgradeneeded = () => ["registros", "fila"].forEach((s) => { if (!r.result.objectStoreNames.contains(s))
                    r.result.createObjectStore(s); });
                r.onsuccess = () => ok(r.result);
                r.onerror = () => erro(r.error);
            }).catch((e) => { this._db = null; throw e; });
        return this._db;
    },
    async todos(loja) {
        const db = await this.abrir();
        return new Promise((ok, erro) => {
            const st = db.transaction(loja).objectStore(loja), ks = st.getAllKeys(), vs = st.getAll();
            vs.onsuccess = () => ok(ks.result.map((k, i) => [k, vs.result[i]]));
            vs.onerror = () => erro(vs.error);
        });
    },
    // pares [[chave, valor]]; valor undefined apaga; limpar: esvazia a loja antes
    async gravar(loja, pares, limpar = false) {
        if (!pares.length && !limpar)
            return;
        const db = await this.abrir();
        return new Promise((ok, erro) => {
            const t = db.transaction(loja, "readwrite"), st = t.objectStore(loja);
            if (limpar)
                st.clear();
            pares.forEach(([k, v]) => (v === undefined ? st.delete(k) : st.put(v, k)));
            t.oncomplete = () => ok();
            t.onerror = () => erro(t.error);
            t.onabort = () => erro(t.error);
        });
    },
};
const LEGADO = "0legado"; // "aparelho" dos eventos vindos do documento das versões anteriores
const TAM_DOC = 700 * 1024; // documento de eventos cheio: o próximo do dia ganha sufixo (_2, _3…)
const Sync = {
    status: "local", user: null, erro: "", pendente: false,
    _ouvintes: new Set(), _fb: null, _db: null, _auth: null, _unsubs: [],
    _aoReceber: null, _obterLocal: null,
    _uid: null, _conta: false, _mapa: new Map(), _fila: new Map(), _voando: new Set(),
    _pronto: false, _eventosOk: false, _legadoOk: false, _semBase: false,
    _ger: 0, _ultimo: null, _anterior: null, _falha: "", _tEnvio: null, _tEntrega: null, _tBase: null,
    on(fn) { this._ouvintes.add(fn); return () => this._ouvintes.delete(fn); },
    _emit() {
        const s = { status: this.status, user: this.user, erro: this.erro, pendente: this.pendente };
        this._ouvintes.forEach((f) => f(s));
    },
    _set(o) { Object.assign(this, o); this._emit(); },
    // a nuvem já foi lida nesta sessão (antes disso, decisões automáticas que dependem dela esperam)
    emDia() { return this.user ? this._pronto : this.status === "local" || this.status === "deslogado"; },
    _atualizarStatus() {
        if (!this.user)
            return;
        const pend = this._fila.size > 0;
        this._set({ pendente: pend, status: this._falha ? "erro" : !navigator.onLine ? "offline" : pend ? "enviando" : this._pronto ? "sincronizado" : "sincronizando",
            erro: this._falha || this.erro });
    },
    _ref(...p) { return this._fb.doc(this._db, "usuarios", this._uid, ...p); },
    _chaveBase() { return "estudos:base:" + (this._uid || ""); },
    async iniciar({ aoReceber, obterLocal }) {
        this._aoReceber = aoReceber;
        this._obterLocal = obterLocal;
        const conf = window.FIREBASE_CONFIG;
        if (!conf || !conf.apiKey) {
            this._set({ status: "local" });
            return;
        }
        this._set({ status: "conectando" });
        try {
            const [app, auth, fs] = await Promise.all([import(FB_URL("app")), import(FB_URL("auth")), import(FB_URL("firestore"))]);
            this._fb = { ...app, ...auth, ...fs };
            const fbApp = app.initializeApp(conf);
            this._db = fs.initializeFirestore(fbApp, {
                localCache: fs.persistentLocalCache({ tabManager: fs.persistentMultipleTabManager() })
            });
            this._auth = auth.getAuth(fbApp);
            auth.onAuthStateChanged(this._auth, (u) => this._aoLogar(u));
            window.addEventListener("online", () => { this._falha = ""; this._agendarEnvio(0); this._atualizarStatus(); });
            window.addEventListener("pagehide", () => this._salvarBase(true));
        }
        catch (e) {
            this._set({ status: "indisponivel", erro: "Não foi possível carregar o Firebase. Abra o app uma vez com internet." });
        }
    },
    async _aoLogar(u) {
        this._unsubs.forEach((f) => { try {
            f();
        }
        catch { } });
        this._unsubs = [];
        this._salvarBase(true);
        Object.assign(this, { _conta: false, _pronto: false, _eventosOk: false, _legadoOk: false, _falha: "", _ultimo: null, _anterior: null });
        if (!u) {
            this._uid = null;
            this._set({ user: null, status: "deslogado", pendente: false });
            return;
        }
        const uid = u.uid;
        this._uid = uid;
        this._set({ user: { uid, email: u.email || "", nome: u.displayName || "" }, status: "sincronizando", erro: "" });
        try {
            await this._abrirConta(uid);
        }
        catch {
            this._mapa = new Map();
            this._fila = new Map();
            this._voando = new Set();
            lsSet("estudos:plano-cursor:" + uid, "0");
        } // sem IndexedDB: só na memória (lê tudo a cada abertura)
        if (this._uid !== uid)
            return; // saiu da conta enquanto lia o aparelho
        // o que mudou aqui sem sincronizar (sem login, ou numa versão anterior) vira evento agora
        const local = paraNuvem(this._obterLocal());
        let base = null;
        try {
            base = JSON.parse(lsGet(this._chaveBase()) || "null");
        }
        catch { }
        this._semBase = !base;
        this._ultimo = local;
        this._anterior = local;
        this._conta = true;
        if (base)
            this._registrar(eventosDe(base, local));
        this._salvarBase(true);
        this._ouvirEventos(uid);
        this._ouvirLegado(uid);
        this._agendarEnvio(0);
        this._atualizarStatus();
    },
    // registros e fila desta conta (outra conta no mesmo aparelho começa do zero)
    async _abrirConta(uid) {
        const kConta = "estudos:plano-conta";
        if (lsGet(kConta) !== uid) {
            await Promise.all([BancoPlano.gravar("registros", [], true), BancoPlano.gravar("fila", [], true)]);
            lsSet("estudos:plano-cursor:" + uid, "0");
            lsSet("estudos:plano-tam", "{}");
            lsSet(kConta, uid);
        }
        const [regs, fila] = await Promise.all([BancoPlano.todos("registros"), BancoPlano.todos("fila")]);
        this._mapa = new Map(regs);
        this._fila = new Map(fila);
        this._voando = new Set();
        let maior = 0;
        this._mapa.forEach((r) => { if (r.t > maior)
            maior = r.t; });
        Relogio.ver(maior);
        if (!this._mapa.size)
            lsSet("estudos:plano-cursor:" + uid, "0"); // aparelho sem os dados: lê tudo
    },
    // aplica eventos novos daqui; t e a fixos só para os eventos do documento antigo
    _registrar(ops, t, a) {
        if (!ops.length || !this._conta)
            return 0;
        const legado = a === LEGADO;
        t = t ?? Relogio.agora();
        a = a ?? idAparelho();
        const regs = [], fila = [];
        let n = 0;
        const docs = this._docs();
        ops.forEach(([p, v]) => {
            const k = chaveDe(p), vj = v === undefined ? undefined : JSON.stringify(v), r = this._mapa.get(k);
            if (r ? r.v === vj : vj === undefined)
                return; // nada muda (ou apagar o que nunca existiu)
            if (!vence({ t, a }, r))
                return; // já há valor mais novo (só no documento antigo)
            const reg = { t, a, ...(vj !== undefined ? { v: vj } : {}) };
            const ev = { p: k, t, ...(vj !== undefined ? { v: vj } : {}), ...(legado ? { a } : {}) };
            this._mapa.set(k, reg);
            regs.push([k, reg]);
            const eid = t.toString(36) + "_" + (n++).toString(36) + (legado ? "l" : "");
            const item = { doc: docs.para(ev), ev };
            this._fila.set(eid, item);
            fila.push([eid, item]);
        });
        docs.salvar();
        if (regs.length) {
            BancoPlano.gravar("registros", regs).catch(() => { });
            BancoPlano.gravar("fila", fila).catch(() => { });
            this._agendarEnvio();
            this._atualizarStatus();
        }
        return regs.length;
    },
    // documento do dia deste aparelho; quando passa do tamanho seguro, o próximo do dia (_2, _3…)
    _docs() {
        const hoje = idAparelho() + "_" + diaDeEstudo(Date.now());
        let tam = {};
        try {
            tam = JSON.parse(lsGet("estudos:plano-tam") || "{}");
        }
        catch { }
        Object.keys(tam).forEach((k) => { if (k !== hoje && !k.startsWith(hoje + "_"))
            delete tam[k]; });
        return {
            para(ev) {
                const b = JSON.stringify(ev).length + 40;
                let id = hoje, i = 1;
                while ((tam[id] || 0) > 0 && (tam[id] || 0) + b > TAM_DOC)
                    id = hoje + "_" + (++i);
                tam[id] = (tam[id] || 0) + b;
                return id;
            },
            salvar() { lsSet("estudos:plano-tam", JSON.stringify(tam)); },
        };
    },
    _agendarEnvio(ms = 600) { clearTimeout(this._tEnvio); this._tEnvio = setTimeout(() => this._despachar(), ms); },
    // manda a fila (um documento por gravação); cada evento sai da fila quando o servidor confirma
    _despachar() {
        if (!this._fb || !this.user || !this._conta)
            return;
        const uid = this._uid, porDoc = new Map();
        this._fila.forEach((it, eid) => { if (!this._voando.has(eid))
            (porDoc.get(it.doc) || porDoc.set(it.doc, []).get(it.doc)).push([eid, it.ev]); });
        const F = this._fb;
        porDoc.forEach((lista, docId) => {
            for (let i = 0; i < lista.length; i += 2000) {
                const parte = lista.slice(i, i + 2000), ev = {};
                parte.forEach(([eid, e]) => { ev[eid] = e; this._voando.add(eid); });
                F.setDoc(this._ref("plano_eventos", docId), { a: idAparelho(), ev, atualizadoEm: F.serverTimestamp() }, { merge: true })
                    .then(() => {
                    if (this._uid !== uid)
                        return;
                    parte.forEach(([eid]) => { this._fila.delete(eid); this._voando.delete(eid); });
                    BancoPlano.gravar("fila", parte.map(([eid]) => [eid, undefined])).catch(() => { });
                    if (this._falha && !this._voando.size)
                        this._falha = "";
                    this._atualizarStatus();
                })
                    .catch((e) => {
                    parte.forEach(([eid]) => this._voando.delete(eid));
                    this._falha = e.code || e.message || String(e);
                    this._atualizarStatus();
                    this._agendarEnvio(30e3); // tenta de novo (cota do dia, rede instável)
                });
            }
        });
    },
    // eventos de todos os aparelhos: só os documentos atualizados depois do último visto (o plano gratuito conta
    // leituras por documento); o cursor avança só depois que o recebido está gravado no aparelho
    _ouvirEventos(uid) {
        const F = this._fb, k = "estudos:plano-cursor:" + uid;
        const q = F.query(F.collection(this._db, "usuarios", uid, "plano_eventos"), F.where("atualizadoEm", ">", F.Timestamp.fromMillis(Number(lsGet(k) || 0))));
        this._unsubs.push(F.onSnapshot(q, { includeMetadataChanges: true }, (snap) => {
            if (this._uid !== uid)
                return;
            let max = 0;
            const regs = [];
            snap.docChanges().forEach((ch) => {
                if (ch.type === "removed")
                    return;
                const d = ch.doc.data({ serverTimestamps: "estimate" }) || {};
                Object.values(d.ev || {}).forEach((e) => {
                    if (!e || typeof e.p !== "string" || typeof e.t !== "number")
                        return;
                    const reg = { t: e.t, a: e.a || d.a || "", ...(typeof e.v === "string" ? { v: e.v } : {}) };
                    Relogio.ver(e.t);
                    const r = this._mapa.get(e.p);
                    if (r && r.t === reg.t && r.a === reg.a)
                        return;
                    if (vence(reg, r)) {
                        this._mapa.set(e.p, reg);
                        regs.push([e.p, reg]);
                    }
                });
                if (!ch.doc.metadata.hasPendingWrites && d.atualizadoEm && d.atualizadoEm.toMillis)
                    max = Math.max(max, d.atualizadoEm.toMillis());
            });
            const servidor = !snap.metadata || !snap.metadata.fromCache;
            BancoPlano.gravar("registros", regs).then(() => {
                if (max)
                    lsSet(k, String(Math.max(Number(lsGet(k) || 0), max - 60e3)));
            }).catch(() => { });
            if (regs.length && this._pronto)
                this._agendarEntrega();
            if (servidor && !this._eventosOk) {
                this._eventosOk = true;
                this._talvezPronto();
            }
        }, (e) => { this._falha = e.code || String(e); this._atualizarStatus(); }));
    },
    // documento das versões anteriores: o que mudou nele desde a última cópia incorporada vira eventos com o
    // horário da gravação dele (a cópia fica na nuvem, então só o primeiro aparelho a ver cada mudança a incorpora)
    _ouvirLegado(uid) {
        const F = this._fb;
        this._unsubs.push(F.onSnapshot(this._ref("estado", "app"), { includeMetadataChanges: true }, (snap) => {
            if (this._uid !== uid || (snap.metadata && snap.metadata.fromCache))
                return;
            this._processarLegado(snap.exists() ? snap.data() : null, uid)
                .catch(() => { })
                .then(() => { if (this._uid === uid && !this._legadoOk) {
                this._legadoOk = true;
                this._talvezPronto();
            } });
        }, () => { if (!this._legadoOk) {
            this._legadoOk = true;
            this._talvezPronto();
        } }));
    },
    async _processarLegado(L, uid) {
        if (!L)
            return;
        const F = this._fb, tL = Number(L.atualizadoEm) || 1, mref = this._ref("plano_meta", "legado");
        const s = await F.getDoc(mref), m = s.exists() ? s.data() : null;
        if (this._uid !== uid || (m && m.t >= tL))
            return;
        let M = VAZIO_NUVEM;
        if (m && m.copia)
            try {
                M = { ...VAZIO_NUVEM, ...JSON.parse(m.copia) };
            }
            catch { }
        const Lc = { ...VAZIO_NUVEM, ...L };
        delete Lc.atualizadoEm;
        Relogio.ver(tL);
        if (this._registrar(eventosDe(M, Lc), tL, LEGADO) && this._pronto)
            this._agendarEntrega();
        this._despachar(); // os eventos saem antes da cópia (o Firestore mantém a ordem)
        await F.setDoc(mref, { copia: JSON.stringify(Lc), t: tL });
    },
    // primeira leitura completa da nuvem nesta sessão
    _talvezPronto() {
        if (this._pronto || !this._eventosOk || !this._legadoOk || !this._conta)
            return;
        this._pronto = true;
        const local = paraNuvem(this._obterLocal());
        const vivos = [...this._mapa.values()].some((r) => r.v !== undefined);
        if (!vivos)
            this._registrar(eventosDe(VAZIO_NUVEM, local)); // conta nova: este aparelho é o ponto de partida
        else if (this._semBase) {
            // aparelho entrando numa conta que já tem progresso
            const nuvem = paraNuvem(daNuvem(materializar(this._mapa)));
            if (!igual(paraNuvem(daNuvem(local)), nuvem) && !window.confirm("Esta conta já tem progresso salvo na nuvem.\n\nOK: usar o progresso da nuvem neste aparelho.\n" +
                "Cancelar: substituir a nuvem pelo progresso deste aparelho."))
                this._registrar(eventosDe(nuvem, local));
        }
        this._semBase = false;
        this._entregar();
    },
    _agendarEntrega(ms = 250) { clearTimeout(this._tEntrega); this._tEntrega = setTimeout(() => this._entregar(), ms); },
    // estado montado dos eventos → app (a geração marca o que o app recebeu daqui; ver enviar)
    _entregar() {
        clearTimeout(this._tEntrega);
        if (!this._pronto || !this._conta)
            return;
        const est = daNuvem(materializar(this._mapa)), n = paraNuvem(est);
        if (igual(n, paraNuvem(this._obterLocal()))) {
            this._ultimo = n;
            this._anterior = n;
        }
        else {
            this._ger++;
            this._ultimo = n;
            this._aoReceber(est, this._ger);
        }
        this._salvarBase();
        this._atualizarStatus();
    },
    // alteração feita no app → eventos. ger: geração do último estado entregue que o app já tinha ao mudar. Um
    // estado de antes da última entrega (efeito atrasado) leva só o que mudou nele, e o app recebe tudo de novo.
    enviar(estado, ger = this._ger) {
        if (!this._conta)
            return; // sem conta ainda: a diferença vai pela base no próximo login
        const n = paraNuvem(estado);
        let ops;
        if (ger === this._ger) {
            ops = eventosDe(this._ultimo, n);
            this._ultimo = n;
        }
        else {
            ops = eventosDe(this._anterior, n);
            this._agendarEntrega(0);
        }
        this._anterior = n;
        this._registrar(ops);
        this._salvarBase();
    },
    // último estado cujas mudanças já viraram eventos: base para o que mudar sem sincronização
    _salvarBase(agora = false) {
        clearTimeout(this._tBase);
        const f = () => { if (this._uid && this._conta && this._anterior)
            lsSet(this._chaveBase(), JSON.stringify(this._anterior)); };
        if (agora)
            f();
        else
            this._tBase = setTimeout(f, 1000);
    },
    async entrarGoogle() {
        const F = this._fb;
        if (!F)
            return;
        try {
            await F.signInWithPopup(this._auth, new F.GoogleAuthProvider());
        }
        catch (e) {
            this._set({ erro: traduzErro(e) });
        }
    },
    async entrarEmail(email, senha, criar) {
        const F = this._fb;
        if (!F)
            return;
        try {
            if (criar)
                await F.createUserWithEmailAndPassword(this._auth, email, senha);
            else
                await F.signInWithEmailAndPassword(this._auth, email, senha);
        }
        catch (e) {
            this._set({ erro: traduzErro(e) });
        }
    },
    async sair() { if (this._auth)
        await this._fb.signOut(this._auth); },
};
function traduzErro(e) {
    const c = e && e.code || "";
    const m = {
        "auth/popup-blocked": "O navegador bloqueou a janela de login. Permita pop-ups ou use e-mail e senha.",
        "auth/popup-closed-by-user": "Janela de login fechada antes de concluir.",
        "auth/unauthorized-domain": "Este endereço não está autorizado no Firebase (Authentication → Configurações → Domínios autorizados).",
        "auth/invalid-credential": "E-mail ou senha incorretos.",
        "auth/wrong-password": "E-mail ou senha incorretos.",
        "auth/user-not-found": "Conta não encontrada. Use \"Criar conta\".",
        "auth/email-already-in-use": "Já existe conta com este e-mail. Use \"Entrar\".",
        "auth/weak-password": "A senha precisa ter pelo menos 6 caracteres.",
        "auth/network-request-failed": "Sem conexão. O login precisa de internet uma única vez.",
        "auth/operation-not-allowed": "Este método de login não está ativado no Firebase.",
    };
    return m[c] || (c ? `Erro: ${c}` : "Erro desconhecido.");
}
function useSync() {
    const [s, setS] = useState({ status: Sync.status, user: Sync.user, erro: Sync.erro, pendente: Sync.pendente });
    useEffect(() => Sync.on(setS), []);
    useEffect(() => {
        const f = () => Sync._atualizarStatus();
        window.addEventListener("online", f);
        window.addEventListener("offline", f);
        return () => { window.removeEventListener("online", f); window.removeEventListener("offline", f); };
    }, []);
    return s;
}
/* ============================================================
   ANKI — leitura pelo AnkiConnect (Anki de computador aberto)
   A associação tema → baralhos e a última leitura sincronizam pelo
   Firebase; a leitura em si só acontece no aparelho que tem o Anki.
   ============================================================ */
const ANKI_LOCAL = "estudos:anki-local";
const ANKI_PADRAO = { ativo: false, url: "http://127.0.0.1:8765", baralhos: [] };
// de onde vêm as contagens neste aparelho: pasta do AnkiDroid, arquivo exportado ou AnkiConnect (computador).
// Quem já usava o AnkiConnect (ativo, sem fonte gravada) continua com ele.
const ehMovel = () => /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent || "");
const fonteAnki = (loc) => loc.fonte || (loc.ativo || !ehMovel() ? "conectar" : temPasta() ? "pasta" : "arquivo");
// Um aparelho lê o Anki por vez (cfg.ankiLeitor, sincronizado): duas coleções fora de sincronia (AnkiDroid já
// revisado × Anki do computador ainda não) fariam as revisões serem marcadas e desmarcadas alternadamente.
// Leituras automáticas só acontecem no aparelho da vez; ler à mão em outro aparelho passa a vez para ele.
const APARELHO = "estudos:aparelho";
const idAparelho = () => { let id = lsGet(APARELHO); if (!id) {
    id = Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
    lsSet(APARELHO, id);
} return id; };
const nomeAparelho = () => {
    const u = navigator.userAgent || "";
    return /Android/i.test(u) ? (/Mobile/i.test(u) ? "celular Android" : "tablet Android") : /iPhone/i.test(u) ? "iPhone" : /iPad/i.test(u) ? "iPad"
        : /Windows/i.test(u) ? "computador Windows" : /Mac/i.test(u) ? "Mac" : "computador";
};
const outroLeitor = (cfg) => (cfg.ankiLeitor && cfg.ankiLeitor.id && cfg.ankiLeitor.id !== idAparelho() ? cfg.ankiLeitor : null);
const ankiLocal = () => { try {
    return { ...ANKI_PADRAO, ...JSON.parse(lsGet(ANKI_LOCAL) || "{}") };
}
catch {
    return { ...ANKI_PADRAO };
} };
const salvarAnkiLocal = (o) => lsSet(ANKI_LOCAL, JSON.stringify(o));
const Anki = {
    async chamar(url, action, params = {}) {
        let r;
        try {
            // corpo como texto simples: evita a requisição prévia de CORS
            r = await fetch(url, { method: "POST", body: JSON.stringify({ action, version: 6, params }) });
        }
        catch {
            throw new Error("Anki não encontrado. Abra o Anki no computador e confira o AnkiConnect (veja o LEIA-ME).");
        }
        const j = await r.json();
        if (j.error)
            throw new Error("AnkiConnect: " + j.error);
        return j.result;
    },
    async baralhos(url) {
        const nomes = await this.chamar(url, "deckNames");
        // só baralhos-folha (sem subbaralhos), que correspondem aos tópicos
        return nomes.filter((n) => n !== "Default" && !nomes.some((m) => m.startsWith(n + "::"))).sort();
    },
    async ler(url, mapa, diasSemana) {
        const ids = Object.keys(mapa).filter((k) => (mapa[k] || []).length);
        if (!ids.length)
            return {};
        const esc = (d) => d.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
        const acoes = [];
        ids.forEach((id) => {
            const q = "(" + mapa[id].map((d) => `deck:"${esc(d)}"`).join(" OR ") + ")";
            acoes.push({ action: "findCards", params: { query: q } });
            acoes.push({ action: "findCards", params: { query: q + " is:due" } });
            acoes.push({ action: "findCards", params: { query: q + " rated:" + diasSemana } });
        });
        const res = await this.chamar(url, "multi", { actions: acoes });
        const val = (x) => (Array.isArray(x) ? x : x && Array.isArray(x.result) ? x.result : []);
        const agora = Date.now(), out = {};
        ids.forEach((id, i) => {
            out[id] = { total: val(res[3 * i]).length, pend: val(res[3 * i + 1]).length, rev: val(res[3 * i + 2]).length, em: agora };
        });
        return out;
    },
};
// ---------- coleção do Anki lida no próprio aparelho: pasta do AnkiDroid ou arquivo exportado ----------
// O leitor (sql.js + vendor/anki-leitor.js) só é carregado quando usado. Só lê: nunca grava na coleção.
const temPasta = () => typeof window !== "undefined" && "showDirectoryPicker" in window;
const PASTA_NOME = "estudos:pasta-anki", PASTA_TRAVA = "estudos:pasta-anki-trava";
const Guarda = {
    abrir() {
        return new Promise((ok, erro) => {
            const r = indexedDB.open("estudos-anki", 1);
            r.onupgradeneeded = () => r.result.createObjectStore("k");
            r.onsuccess = () => ok(r.result);
            r.onerror = () => erro(r.error);
        });
    },
    async ler(k) {
        const db = await this.abrir();
        return new Promise((ok, erro) => {
            const r = db.transaction("k").objectStore("k").get(k);
            r.onsuccess = () => ok(r.result);
            r.onerror = () => erro(r.error);
        });
    },
    async gravar(k, v) {
        const db = await this.abrir();
        return new Promise((ok, erro) => {
            const t = db.transaction("k", "readwrite");
            t.objectStore("k").put(v, k);
            t.oncomplete = () => ok();
            t.onerror = () => erro(t.error);
        });
    },
};
const AnkiLocal = {
    _libs: null,
    carregar() {
        if (!this._libs)
            this._libs = (async () => {
                const script = (src) => new Promise((ok, erro) => {
                    const el = document.createElement("script");
                    el.src = src;
                    el.onload = ok;
                    el.onerror = () => erro(new Error("Não foi possível carregar o leitor do Anki."));
                    document.head.appendChild(el);
                });
                if (!window.initSqlJs)
                    await script("./vendor/sql-wasm.js");
                if (!window.AnkiLeitor)
                    await script("./vendor/anki-leitor.js");
                return { SQL: await window.initSqlJs({ locateFile: (f) => "./vendor/" + f }), L: window.AnkiLeitor };
            })().catch((e) => { this._libs = null; throw e; });
        return this._libs;
    },
    // descompacta (deflate) com teto de tamanho: um pacote corrompido ou malicioso não esgota a memória do aparelho
    async inflar(b) {
        const leitor = new Blob([b]).stream().pipeThrough(new DecompressionStream("deflate-raw")).getReader(), partes = [];
        let n = 0;
        for (;;) {
            const { done, value } = await leitor.read();
            if (done)
                break;
            n += value.length;
            if (n > 1 << 30) {
                leitor.cancel().catch(() => { });
                throw new Error("Pacote grande demais para este aparelho.");
            }
            partes.push(value);
        }
        const out = new Uint8Array(n);
        let o = 0;
        partes.forEach((p) => { out.set(p, o); o += p.length; });
        return out;
    },
    _pasta: null, // acesso à pasta nesta sessão
    async conectarPasta() {
        const h = await window.showDirectoryPicker({ id: "ankidroid", mode: "read" });
        this._pasta = h;
        lsSet(PASTA_NOME, h.name);
        lsSet(PASTA_TRAVA, "");
        try {
            await Guarda.gravar("pasta", h);
        }
        catch { /* sem guardar: pede a pasta de novo na próxima abertura */ }
        return h.name;
    },
    nomePasta: () => lsGet(PASTA_NOME) || "",
    // Recupera o acesso guardado. Se a recuperação derrubar a página (navegador com falha nisso), a marca fica
    // gravada e as próximas aberturas não tentam de novo sozinhas: pedem para reconectar a pasta.
    async pasta() {
        if (this._pasta)
            return this._pasta;
        if (lsGet(PASTA_TRAVA) === "1")
            throw Object.assign(new Error("Reconecte a pasta do AnkiDroid em Dados › Anki (a última tentativa de abri-la falhou)."), { semPermissao: true });
        if (!lsGet(PASTA_NOME))
            return null;
        // uma recuperação por vez (duas ao mesmo tempo veriam a trava uma da outra)
        if (!this._recuperando)
            this._recuperando = (async () => {
                lsSet(PASTA_TRAVA, "1");
                try {
                    this._pasta = (await Guarda.ler("pasta")) || null;
                }
                finally {
                    lsSet(PASTA_TRAVA, "");
                }
                return this._pasta;
            })().finally(() => { this._recuperando = null; });
        return this._recuperando;
    },
    // pedir = true só quando você toca no botão (o navegador só mostra o pedido de permissão nesse caso).
    // anterior: assinatura (data e tamanho dos arquivos) da última leitura; se nada mudou, não relê.
    async lerPasta(pedir, anterior) {
        const h = await this.pasta().catch((e) => { if (e.semPermissao)
            throw e; return null; });
        if (!h)
            throw new Error("Conecte a pasta do AnkiDroid em Dados › Anki.");
        let perm = await h.queryPermission({ mode: "read" });
        if (perm !== "granted" && pedir)
            perm = await h.requestPermission({ mode: "read" });
        if (perm !== "granted")
            throw Object.assign(new Error("Toque em “Ler do Anki” para liberar a leitura da pasta."), { semPermissao: true });
        const alca = async (dir, nome) => { try {
            return await dir.getFileHandle(nome);
        }
        catch {
            return null;
        } };
        const arq = async (a) => { try {
            return a ? await a.getFile() : null;
        }
        catch {
            return null;
        } };
        const marca = (...fs) => fs.map((f) => (f ? f.lastModified + "/" + f.size : "-")).join(":");
        for (let tentativa = 1;; tentativa++) {
            try {
                let dir = h, colA = await alca(h, "collection.anki2");
                if (!colA) {
                    try {
                        dir = await h.getDirectoryHandle("AnkiDroid");
                        colA = await alca(dir, "collection.anki2");
                    }
                    catch { }
                }
                if (colA) {
                    const walA = await alca(dir, "collection.anki2-wal");
                    const col = await colA.getFile(), wal = await arq(walA), assinatura = marca(col, wal);
                    if (anterior && assinatura === anterior)
                        return { inalterado: true, assinatura };
                    const principal = new Uint8Array(await col.arrayBuffer()), w = wal ? new Uint8Array(await wal.arrayBuffer()) : null;
                    // o AnkiDroid pode ter gravado entre a leitura do banco e a do -wal: confere e, se mudou, lê de novo
                    if (marca(await arq(colA), await arq(walA)) !== assinatura) {
                        if (tentativa < 3)
                            continue;
                        throw new Error("A coleção estava sendo gravada pelo AnkiDroid. Tente de novo em instantes.");
                    }
                    return { arquivos: { principal, wal: w }, quando: Date.now(), origem: "pasta do AnkiDroid", assinatura };
                }
                // sem a coleção (pasta errada ou bloqueada): usa o backup automático mais recente
                let melhor = null;
                try {
                    const bk = await dir.getDirectoryHandle("backup");
                    for await (const [nome, fh] of bk.entries())
                        if (fh.kind === "file" && /\.colpkg$/i.test(nome)) {
                            const f = await fh.getFile();
                            if (!melhor || f.lastModified > melhor.lastModified)
                                melhor = f;
                        }
                }
                catch { }
                if (!melhor)
                    throw new Error("Não encontrei a coleção nessa pasta. Conecte a pasta “AnkiDroid” (Armazenamento interno › AnkiDroid).");
                const assinatura = "backup:" + melhor.name + ":" + marca(melhor);
                if (anterior && assinatura === anterior)
                    return { inalterado: true, assinatura };
                return { arquivos: { principal: new Uint8Array(await melhor.arrayBuffer()) }, quando: Math.min(melhor.lastModified, Date.now()),
                    origem: "backup do AnkiDroid", assinatura };
            }
            catch (e) {
                // arquivo alterado durante a leitura (o Chrome recusa ler): espera um pouco e tenta de novo
                if (e && e.name === "NotReadableError") {
                    if (tentativa < 3) {
                        await new Promise((ok) => setTimeout(ok, 400));
                        continue;
                    }
                    throw new Error("A coleção estava sendo gravada pelo AnkiDroid. Tente de novo em instantes.");
                }
                throw e;
            }
        }
    },
    // data do arquivo no futuro (relógio errado, cópia estranha) vira "agora": senão travaria as leituras seguintes
    async lerArquivo(f) {
        const agora = Date.now();
        return { arquivos: { principal: new Uint8Array(await f.arrayBuffer()) }, quando: Math.min(f.lastModified || agora, agora),
            origem: "arquivo exportado", parcial: /\.apkg$/i.test(f.name || "") };
    },
    // abre a coleção, lista os baralhos e conta por aula; mapaPara(baralhos) decide o mapa (associa na 1ª vez)
    async processar(leitura, mapaPara) {
        const { SQL, L } = await this.carregar();
        const col = await L.abrir(SQL, leitura.arquivos, this.inflar);
        leitura.arquivos = null;
        try {
            if (!L.temAgendamento(col))
                throw new Error("Este arquivo não tem o histórico de revisões (exportado sem agendamento). No AnkiDroid, use ⋮ › Exportar coleção.");
            const baralhos = L.nomesFolha(col), mapa = mapaPara(baralhos), dia = dataISO(leitura.quando);
            const dias = Math.min(365, diffDays(sabado(dia), dia) + 1);
            return { baralhos, mapa, contagens: L.contar(col, mapa, dias, leitura.quando) };
        }
        finally {
            col.db.close();
        }
    },
};
// associação automática por semelhança de nomes (tema do cronograma × nome do baralho)
// títulos completos do MEDPlanner, usados só para comparar com os nomes dos baralhos
const TITULO_ORIGINAL = {
    "Amenorreia e ovário policístico": "Amenorreia e Ovário Policístico",
    "Diagnóstico de gravidez e pré-natal": "Diagnóstico de Gravidez, Modificações do Organismo Materno e Pré-Natal",
    "Assistência ao parto e parto prematuro": "Assistência Clínica ao Parto e Parto Prematuro",
    "Saúde do trabalhador + ética médica": "Saúde do Trabalhador e Ética Médica",
    "Crescimento, desenvolvimento e puberdade": "Crescimento e Desenvolvimento Normais; Puberdade Normal",
    "Anemias II (hemolíticas, falciforme)": "Anemia II Anemias Hemolíticas Anemia Falciforme",
    "Pré-operatório, risco cirúrgico e complicações": "Preparo Pré-Operatório, Risco Cirúrgico e Complicações em Cirurgia",
    "Doenças cirúrgicas do intestino I": "Doenças Cirúrgicas do Intestino I Vascular e Obstrução",
    "Doenças cirúrgicas do intestino II": "Doenças Cirúrgicas do Intestino II Diverticulose, Polipose, Câncer e Apendicite",
    "Sangramentos na gravidez II e DHP": "Sangramentos na Gravidez II e Doença Hemolítica Perinatal",
    "Pancreatite e câncer de pâncreas": "Pancreatite Aguda e Crônica, Câncer de Pâncreas",
    "Hepatologia; hepatites virais": "Introdução à Hepatologia; Hepatites Virais",
    "Cirrose: complicações e hipertensão porta": "Cirrose e suas Complicações, Hipertensão Porta, Ascite, Encefalopatia",
    "Climatério, distopia e incontinência": "Climatério, Distopia e Incontinência Urinária",
    "Desnutrição e baixa estatura": "Distúrbios do Crescimento: Desnutrição e Baixa Estatura",
    "HAS e crise hipertensiva": "Hipertensão Arterial Sistêmica; Crise Hipertensiva",
    "Doença arterial coronariana: IAM e angina": "Doença Arterial Coronariana: IAM e Angina",
    "SUS I: histórico e legislação": "SUS I Evolução Histórica e Legislação",
    "SUS II: atenção básica e financiamento": "SUS II Atenção Básica e Financiamento",
    "Distúrbios hipertensivos da gestação, DM e gemelaridade": "Distúrbios Hipertensivos da Gestação, Diabetes e Gemelaridade",
    "Sofrimento fetal, fórcipe e puerpério": "Sofrimento Fetal, Avaliação da Vitalidade Fetal, Fórcipe e Puerpério",
    "AIDS": "AIDS HIV",
};
// matéria do baralho (nível acima do tópico) → grande área do cronograma; evita misturar áreas
const MATERIA_AREA = { ginecologia: "GO", obstetricia: "GO", pediatria: "PEDIATRIA", preventiva: "PREVENTIVA",
    cirurgia: "CIRURGIA", urologia: "CIRURGIA", ortopedia: "CIRURGIA", oftalmologia: "CIRURGIA",
    nefrologia: "CLÍNICA", reumatologia: "CLÍNICA", hematologia: "CLÍNICA", gastroenterologia: "CLÍNICA",
    cardiologia: "CLÍNICA", hepatologia: "CLÍNICA", endocrinologia: "CLÍNICA", pneumologia: "CLÍNICA",
    infectologia: "CLÍNICA", neurologia: "CLÍNICA", psiquiatria: "CLÍNICA", dermatologia: "CLÍNICA" };
const areaDoBaralho = (d) => {
    const partes = d.split("::").slice(0, -1).reverse();
    for (const p of partes) {
        const t = p.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim().split(/\s+/)[0];
        if (MATERIA_AREA[t])
            return MATERIA_AREA[t];
    }
    return null;
};
const GENERICAS = new Set(("de da do das dos e a o as os na no nas nos em com para por sua seu suas seus " +
    "doenca doencas sindrome sindromes disturbio disturbios parte introducao complicacoes causas tratamento " +
    "geral aula resumo normal normais agudo aguda cronico cronica suas").split(" "));
const SINONIMOS = { sop: "ovario policistico", tiroide: "tireoide", has: "hipertensao arterial sistemica",
    op: "operatorio", imunizacao: "vacinacao", sus: "sistema unico saude", iam: "infarto", gestacional: "gravidez",
    tep: "tromboembolismo pulmonar", dpoc: "dpoc", ist: "infeccoes sexualmente transmissiveis", pcr: "parada cardiorrespiratoria", base: "basico", disabsortivas: "diarreia cronica" };
const ROMANOS = new Set(["i", "ii", "iii", "iv", "v"]);
const tokens = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, " ").trim().split(" ")
    .flatMap((t) => (SINONIMOS[t] ? SINONIMOS[t].split(" ") : [t]))
    .filter((t) => t && !GENERICAS.has(t));
// mesma palavra, plural ou flexão próxima (ex.: mama/mamas, anticoncepção/anticoncepcionais)
const mesmo = (a, b) => {
    if (a === b)
        return true;
    if (a.length >= 7 && b.length >= 7)
        return a.slice(0, 7) === b.slice(0, 7);
    const [c, l] = a.length <= b.length ? [a, b] : [b, a];
    return c.length >= 4 && l.startsWith(c) && l.length - c.length <= 2;
};
// Pontuação = fração do nome do baralho coberta pela aula, com peso maior para palavras raras
// (palavras que aparecem em muitas aulas, como "clínica" ou "câncer", pesam pouco).
// Baralhos dos lotes do Claude → aulas do curso (mapa da conversa de flashcards, 16/12/2026). O baralho de lote é
// reconhecido pelo GUID das notas (mc-<baralho>-NNN) e a aula pelo começo do tema (vale para qualquer curso com os
// mesmos nomes de aula; o que não casar fica com a associação automática). Baralho que cobre duas aulas liga às duas.
const AULAS_DOS_LOTES = {
    "ciclo-menstrual": ["Ciclo menstrual e anticoncepção"],
    "anticoncepcionais": ["Ciclo menstrual e anticoncepção"],
    "glomerulopatias": ["Glomerulopatias I", "Glomerulopatias II"],
    "amenorreia-sop": ["Amenorreia e ovário policístico"],
    "trauma-abcde": ["Trauma I", "Trauma II"],
    "trauma-torax-abdome": ["Trauma I", "Trauma II"],
    "disturbios-hidroeletroliticos": ["Distúrbio hidroeletrolítico"],
    "diagnostico-gestacional": ["Diagnóstico de gravidez e pré-natal"],
    "prenatal": ["Diagnóstico de gravidez e pré-natal"],
    "insuficiencia-renal": ["Insuficiência renal"],
    "disturbios-acido-base": ["Distúrbio ácido-básico"],
    "medidas-saude-coletiva": ["Medidas de saúde coletiva"],
    "neonatologia": ["Neonatologia I", "Neonatologia II"],
    "estudos-epidemiologicos": ["Estudos epidemiológicos"],
    "obstrucoes-urinarias": ["Urologia"],
    "artrites-1": ["Introdução à reumatologia e artrites"],
    "artrites-2": ["Gota; febre reumática"],
    "epidemiologia-clinica": ["Epidemiologia clínica"],
    "cicatrizacao-queimaduras": ["Queimadura e cirurgia plástica"],
    "estatica-assistencia-parto": ["Assistência ao parto e parto prematuro"],
    "prematuridade-bolsa-rota": ["Assistência ao parto e parto prematuro"],
    "cesariana": ["Assistência ao parto e parto prematuro"],
    "colagenoses": ["Colagenoses"],
    "niveis-prevencao": ["Vigilância da saúde"],
    "saude-trabalhador": ["Saúde do trabalhador + ética médica"],
    "do-etica": ["Saúde do trabalhador + ética médica"],
    "cirurgia-pediatrica": ["Cirurgia pediátrica"],
    "aleitamento": ["Aleitamento materno"],
    "vasculites": ["Vasculites"],
    "anemias": ["Anemias I"],
    "crescimento-desenvolvimento-puberdade": ["Crescimento, desenvolvimento e puberdade"],
    "leucemia": ["Leucemias agudas e crônicas"],
    "anemias-hemoliticas": ["Anemias II"],
    "preop-complicacoes": ["Pré-operatório, risco cirúrgico e complicações"],
    "linfomas-mieloma": ["Linfomas e mieloma múltiplo"],
    "hemostasia": ["Distúrbios da hemostasia"],
    "hernias": ["Hérnias da parede abdominal"],
    "doencas-esofago": ["Doenças do esôfago"],
    "sua": ["Sangramento uterino anormal, endometriose e infertilidade"],
    "infertilidade": ["Sangramento uterino anormal, endometriose e infertilidade"],
    "sindromes-disabsortivas": ["Doenças clínicas do intestino"],
    "dii": ["Doenças clínicas do intestino"],
    "doencas-estomago": ["Doenças do estômago"],
    "apendicite-diverticular": ["Doenças cirúrgicas do intestino I"],
    "obstrucao-intestinal": ["Doenças cirúrgicas do intestino I"],
    "sangramentos-1a-metade": ["Sangramentos na gravidez I"],
    "sangramentos-2a-metade": ["Sangramentos na gravidez II e DHP"],
    "doenca-hemolitica-rh": ["Sangramentos na gravidez II e DHP"],
    "polipos-cancer-colorretal": ["Doenças cirúrgicas do intestino II"],
    "doenca-vascular-intestinal": ["Doenças cirúrgicas do intestino II"],
    "proctologia": ["Doenças cirúrgicas do intestino II"],
    "via-biliar": ["Doença das vias biliares"],
    "pancreas": ["Pancreatite e câncer de pâncreas"],
    "hepatites-virais": ["Hepatologia; hepatites virais"],
    "cirrose": ["Cirrose e suas causas"],
    "complicacoes-cirrose": ["Cirrose: complicações e hipertensão porta"],
    "climaterio": ["Climatério, distopia e incontinência"],
    "uroginecologia": ["Climatério, distopia e incontinência"],
    "taquiarritmias": ["Arritmias I"],
    "disturbios-crescimento": ["Desnutrição e baixa estatura"],
    "bradiarritmias": ["Arritmias II"],
    "pcr": ["Arritmias II"],
    "vacinacao": ["Imunização"],
    "cancer-mama": ["Doença das mamas e ovários"],
    "cancer-ovario": ["Doença das mamas e ovários"],
    "insuficiencia-cardiaca": ["Insuficiência cardíaca"],
    "valvopatias": ["Valvopatias"],
    "has": ["HAS e crise hipertensiva"],
    "diarreia-aguda": ["Diarreia aguda e desidratação"],
    "diarreia-cronica": ["Diarreia aguda e desidratação"],
    "sindromes-coronarianas-1": ["Doença arterial coronariana"],
    "sindromes-coronarianas-2": ["Doença arterial coronariana"],
    "complicacoes-pos-iam": ["Doença arterial coronariana"],
    "sus": ["SUS I"],
    "neoplasias-colo-endometrio": ["Lesões precursoras, câncer de colo e endométrio"],
    "tiroide": ["Tireoide"],
    "atencao-basica": ["SUS II"],
    "infeccoes-respiratorias-agudas": ["Infecções respiratórias agudas I", "Infecções respiratórias agudas II"],
    "suprarrenal": ["Doenças da suprarrenal"],
    "diabetes-mellitus": ["Diabetes mellitus"],
    "doencas-clinicas-gestacao": ["Distúrbios hipertensivos da gestação, DM e gemelaridade"],
    "asma": ["Asma e DPOC"],
    "dpoc": ["Asma e DPOC"],
    "cancer-pulmao": ["Câncer de pulmão, TEP"],
    "tep": ["Câncer de pulmão, TEP"],
    "nefrologia-pediatrica": ["Nefrologia pediátrica"],
    "pneumonia-comunitaria": ["Pneumonia e complicações"],
    "pneumonia-hospitalar": ["Pneumonia e complicações"],
    "derrame-pleural": ["Pneumonia e complicações"],
    "tuberculose": ["Tuberculose"],
    "tuberculose-tratamento": ["Tuberculose"],
    "hiv-aids": ["AIDS"],
    "parasitoses": ["Parasitoses intestinais"],
    "endocardite": ["Endocardite infecciosa / meningite"],
    "meningite": ["Endocardite infecciosa / meningite"],
    "sofrimento-fetal-forcipe-puerperio": ["Sofrimento fetal, fórcipe e puerpério"],
    "ist-violencia-sexual": ["Infecções sexualmente transmissíveis"],
    "sindromes-febris": ["Síndromes febris"],
    "cefaleia-epilepsia": ["Neurologia I"],
    "ave": ["Neurologia II"],
    "doencas-exantematicas": ["Doenças exantemáticas"],
    "fraqueza-parkinson-demencia": ["Neurologia III"],
    "psiquiatria": ["Psiquiatria I", "Psiquiatria II"],
    "cirurgia-bariatrica": ["Especialidade cirúrgica I"],
    "cirurgia-vascular": ["Especialidade cirúrgica I"],
    "dermato-piodermites": ["Dermatologia I"],
    "dermato-infectoparasitarias": ["Dermatologia I"],
    "dermato-eczema": ["Dermatologia II"],
    "dermato-farmacodermias": ["Dermatologia II"],
    "dermato-psoriase-bulhoses-cancer": ["Dermatologia II"],
    "ortopedia": ["Ortopedia I", "Ortopedia II"],
    "ortopedia-pediatrica": ["Ortopedia I", "Ortopedia II"]
};
// tema da aula começa pelo nome dado (sem confundir "Neurologia I" com "Neurologia II")
const casaTema = (tema, nome) => { const t = normal(tema), n = normal(nome); return t === n || (t.startsWith(n) && !/[a-z0-9]/.test(t[n.length])); };
function associarBaralhos(blocos, baralhos, slugs = new Map()) {
    const out = {}, resto = [];
    baralhos.forEach((d) => {
        const nomes = [...(slugs.get(d) || [])].flatMap((s) => AULAS_DOS_LOTES[s] || []);
        const alvo = nomes.length ? blocos.filter((b) => nomes.some((n) => casaTema(b.tema, n))) : [];
        if (alvo.length)
            alvo.forEach((b) => { var _a; (out[_a = b.id] || (out[_a] = [])); if (!out[b.id].includes(d))
                out[b.id].push(d); });
        else
            resto.push(d);
    });
    const auto = associarAutomatico(blocos, resto);
    Object.entries(auto).forEach(([id, l]) => { out[id] = [...new Set([...(out[id] || []), ...l])]; });
    return out;
}
// Associação completada com os baralhos do app: cada aula mantém o que já tinha (baralho que não existe aqui só não
// conta cartões, e volta a valer se a leitura do Anki for religada), menos os baralhos de lote, que são refeitos pelo
// mapa acima (a 2.6 os ligava só pela associação automática, que errava em alguns), e ganha os encontrados agora
function remapearBaralhos(mapa, blocos, baralhos, slugs = new Map()) {
    const novo = associarBaralhos(blocos, baralhos, slugs), out = {};
    blocos.forEach((b) => {
        const l = [...new Set([...(mapa[b.id] || []).filter((d) => !slugs.has(d)), ...(novo[b.id] || [])])];
        if (l.length)
            out[b.id] = l;
    });
    return out;
}
function associarAutomatico(blocos, baralhos) {
    const textos = blocos.map((b) => {
        const t = [...new Set([...tokens(b.tema), ...tokens(TITULO_ORIGINAL[b.tema] || "")])];
        return { b, romanos: t.filter((x) => ROMANOS.has(x)), pal: t.filter((x) => !ROMANOS.has(x)) };
    });
    const N = textos.length;
    // aulas que contêm cada palavra (calculado uma vez por palavra: os baralhos repetem muito as mesmas)
    const cobertura = new Map();
    const aulasCom = (u) => {
        if (!cobertura.has(u))
            cobertura.set(u, new Set(textos.flatMap((x, i) => (x.pal.some((t) => mesmo(t, u)) ? [i] : []))));
        return cobertura.get(u);
    };
    // palavras raras pesam mais; palavras que não aparecem em nenhuma aula não ajudam a escolher e pesam o mínimo
    const peso = (u) => { const df = aulasCom(u).size; return df === 0 ? 0.2 : Math.log(1 + N / df); };
    const mapa = {};
    baralhos.forEach((d) => {
        const B = tokens(d.split("::").pop());
        const rB = B.filter((t) => ROMANOS.has(t)), pal = [...new Set(B.filter((t) => !ROMANOS.has(t)))];
        if (!pal.length)
            return;
        const pesos = pal.map(peso), totalPeso = pesos.reduce((a, x) => a + x, 0);
        const area = areaDoBaralho(d);
        const notas = textos.map((x, i) => {
            if (area && x.b.area !== area)
                return [x.b, 0];
            if (rB.length && x.romanos.length && rB.join() !== x.romanos.join())
                return [x.b, 0];
            const cob = pal.reduce((a, u, k) => a + (aulasCom(u).has(i) ? pesos[k] : 0), 0) / totalPeso;
            return [x.b, cob];
        });
        const max = Math.max(0, ...notas.map((x) => x[1]));
        if (max < 0.5)
            return;
        notas.filter((x) => x[1] >= max - 0.001).forEach(([b]) => { var _a; (mapa[_a = b.id] || (mapa[_a] = [])); if (!mapa[b.id].includes(d))
            mapa[b.id].push(d); });
    });
    return mapa;
}
const ehAndroid = () => /Android/i.test(navigator.userAgent || "");
const ABRIR_ANKIDROID = "intent:#Intent;action=android.intent.action.MAIN;category=android.intent.category.LAUNCHER;package=com.ichi2.anki;end";
const horaCurta = (ms) => new Date(ms).toLocaleString("pt-BR", { timeZone: FUSO, day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
/* ============================================================
   IMPORTADOR DE CRONOGRAMA — CSV (exportação do Notion) ou JSON
   Colunas reconhecidas pelo nome: semana, área, aula (principal), aulas bônus, trilha.
   Estrelas das bônus e trilha das aulas vêm do MEDCURSO 2026 quando o título é o mesmo
   (ou quase); o que não tiver correspondência entra sem estrelas e com trilha "ND".
   ============================================================ */
const normal = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
// CSV com aspas, quebras de linha dentro de aspas e separador , ; ou tab (detectado na 1ª linha)
function lerTabela(texto, sepForcado = null) {
    const t = String(texto || "").replace(/^\uFEFF/, "");
    const primeira = t.split(/\r?\n/)[0] || "";
    const sep = sepForcado || [",", ";", "\t"].map((c) => [c, primeira.split(c).length]).sort((a, b) => b[1] - a[1])[0][0];
    const linhas = [];
    let campo = "", linha = [], aspas = false;
    for (let i = 0; i < t.length; i++) {
        const ch = t[i];
        if (aspas) {
            if (ch === '"') {
                if (t[i + 1] === '"') {
                    campo += '"';
                    i++;
                }
                else
                    aspas = false;
            }
            else
                campo += ch;
        }
        else if (ch === '"' && campo === "")
            aspas = true;
        else if (ch === sep) {
            linha.push(campo);
            campo = "";
        }
        else if (ch === "\n" || ch === "\r") {
            if (ch === "\r" && t[i + 1] === "\n")
                i++;
            linha.push(campo);
            campo = "";
            if (linha.some((c) => c.trim()))
                linhas.push(linha);
            linha = [];
        }
        else
            campo += ch;
    }
    linha.push(campo);
    if (linha.some((c) => c.trim()))
        linhas.push(linha);
    return linhas;
}
const areaDeTexto = (s) => {
    const t = normal(s);
    if (!t)
        return null;
    if (/gineco|obstet|\bgo\b|^go$/.test(t))
        return "GO";
    if (/pediat/.test(t))
        return "PEDIATRIA";
    if (/cirurg/.test(t))
        return "CIRURGIA";
    if (/prevent|coletiva|epidemio/.test(t))
        return "PREVENTIVA";
    if (/clinic/.test(t))
        return "CLÍNICA";
    return null;
};
// semelhança entre títulos: fração das palavras de cada um encontradas no outro (as duas precisam ser altas)
function semelhanca(a, b) {
    const A = [...new Set(tokens(a))], B = [...new Set(tokens(b))];
    if (!A.length || !B.length)
        return normal(a) === normal(b) ? 1 : 0;
    const ra = A.filter((x) => B.some((y) => mesmo(x, y))).length / A.length;
    const rb = B.filter((y) => A.some((x) => mesmo(x, y))).length / B.length;
    // um título inteiro dentro do outro ("Abordagem laparoscópica" × "Hérnias: abordagem laparoscópica") também vale,
    // desde que o menor tenha ao menos duas palavras (uma palavra só, como "Miscelânea", é vaga demais)
    const contido = (ra === 1 || rb === 1) && Math.min(A.length, B.length) >= 2 ? 0.8 : 0;
    return Math.max(Math.min(ra, rb), contido);
}
function melhorCorrespondencia(nome, lista, pegar) {
    let melhor = null, nota = 0;
    lista.forEach((x) => { const s = semelhanca(nome, pegar(x)); if (s > nota) {
        nota = s;
        melhor = x;
    } });
    return nota >= 0.75 ? melhor : null;
}
const BONUS_2026 = Object.values(BONUS_PADRAO).flat();
// tira links do Notion, emojis e estrelas de destaque (ex.: "🌟 Triagem Neonatal 🌟")
const limparTitulo = (s) => String(s || "").replace(/\s*\(https?:[^)]*\)/g, "")
    .replace(/[\p{Extended_Pictographic}\u2605\u2606\uFE0F]/gu, "").replace(/\s+/g, " ").trim();
const VAZIOS = new Set(["-", "–", "—", "nenhuma", "nenhum", "n/a", "na", "nao ha", "sem bonus"]);
// bônus numa célula: uma por linha (ou separadas por ";"); vírgulas só separam se os pedaços forem bônus conhecidas
function separarBonus(cel) {
    const partes = String(cel || "").split(/\r?\n|;|\s\|\s/).map(limparTitulo).filter((p) => p && !VAZIOS.has(normal(p)));
    return partes.flatMap((p) => {
        if (!p.includes(","))
            return [p];
        const pedacos = p.split(/\s*,\s*/).filter(Boolean);
        const conhecidos = pedacos.filter((x) => melhorCorrespondencia(x, BONUS_2026, (b) => b[0])).length;
        return conhecidos >= Math.ceil(pedacos.length / 2) ? pedacos : [p];
    });
}
// texto do arquivo -> { curso, resumo } ou { erro }; um arquivo de formato inesperado vira mensagem, não exceção
function montarCurso(texto, opc) {
    try {
        return montarCursoBruto(texto, opc);
    }
    catch (e) {
        return { erro: "Formato não reconhecido: " + (e && e.message ? e.message : e) };
    }
}
function montarCursoBruto(texto, { nome, inicio }) {
    let aulas = [], bonusLista = [];
    const bruto = String(texto || "").trim();
    if (!bruto)
        return { erro: "Arquivo vazio." };
    if (bruto[0] === "{" || bruto[0] === "[") {
        let j;
        try {
            j = JSON.parse(bruto);
        }
        catch {
            return { erro: "JSON inválido." };
        }
        if (Array.isArray(j))
            j = { aulas: j };
        if (Array.isArray(j.crono))
            aulas = j.crono.map(([semana, area, tema, tier]) => ({ semana, area, tema, tier }));
        else
            aulas = (j.aulas || []).map((a) => ({ semana: a.semana, area: a.area, tema: a.tema || a.aula || a.titulo, tier: a.trilha || a.tier }));
        if (j.bonus && !Array.isArray(j.bonus))
            Object.entries(j.bonus).forEach(([s, l]) => l.forEach(([n, u, f, e]) => bonusLista.push({ semana: s, nome: n, usp: u, uni: f, extra: e })));
        else
            (j.bonus || []).forEach((b) => bonusLista.push({ semana: b.semana, nome: b.nome, usp: b.usp, uni: b.unifesp ?? b.uni, extra: b.extra }));
        if (!nome && j.nome)
            nome = j.nome;
        if (!inicio && j.inicio)
            inicio = j.inicio;
    }
    else {
        const linhas = lerTabela(bruto);
        if (linhas.length < 2)
            return { erro: "A tabela precisa de um cabeçalho e ao menos uma linha." };
        const cab = linhas[0].map(normal);
        const col = (...padroes) => cab.findIndex((c) => padroes.some((p) => p.test(c)));
        const cSem = col(/^semana$/, /semana/), cArea = col(/^area$/, /grande area/, /area/, /especialidade/);
        const cBon = col(/bonus/);
        const cAula = col(/aula principal/, /^aula$/, /^aulas?$/, /^tema$/, /titulo/, /^nome$/, /^name$/, /aula(?!.*bonus)/);
        const cTier = col(/trilha/, /^tier$/, /prioridade/, /questoes/);
        if (cSem < 0 || cAula < 0)
            return { erro: "Não encontrei as colunas de semana e de aula no cabeçalho." };
        linhas.slice(1).forEach((l) => {
            const n = (String(l[cSem] || "").match(/\d+/) || [])[0];
            if (!n)
                return;
            const semana = String(Number(n)).padStart(2, "0");
            const area = cArea >= 0 ? l[cArea] : "";
            // uma aula por linha da tabela; linhas seguintes da célula são anotações (ex.: "Dever de casa: ...")
            const tema = String(l[cAula] || "").split(/\r?\n/).map(limparTitulo).find((x) => x && !VAZIOS.has(normal(x)));
            if (tema)
                aulas.push({ semana, area, tema, tier: cTier >= 0 ? l[cTier] : "" });
            if (cBon >= 0)
                separarBonus(l[cBon]).forEach((b) => bonusLista.push({ semana, nome: b }));
        });
    }
    aulas = aulas.filter((a) => a.tema && String(a.semana || "").match(/\d/))
        .map((a) => ({ ...a, semana: String(Number(String(a.semana).match(/\d+/)[0])).padStart(2, "0") }));
    if (!aulas.length)
        return { erro: "Nenhuma aula reconhecida." };
    const vistos = new Set();
    aulas = aulas.filter((a) => { const k = a.semana + "|" + normal(a.tema); if (vistos.has(k))
        return false; vistos.add(k); return true; })
        .sort((a, b) => Number(a.semana) - Number(b.semana));
    let semArea = 0, trilhaHerdada = 0, comEstrelas = 0;
    const crono = aulas.map((a) => {
        const igual = melhorCorrespondencia(a.tema, CRONO_PADRAO, (c) => TITULO_ORIGINAL[c[2]] ? c[2] + " " + TITULO_ORIGINAL[c[2]] : c[2]);
        let area = areaDeTexto(a.area) || (igual ? igual[1] : null);
        if (!area) {
            area = "CLÍNICA";
            semArea++;
        }
        // trilha: letra (A, B, C) ou a sequência de questões do MEDPlanner ("25-20-15-10-5" = A)
        let tier = String(a.tier || "").trim().toUpperCase();
        const seq = tier.replace(/\s/g, "");
        const porSeq = Object.keys(TRILHAS).find((k) => k !== "ND" && TRILHAS[k].join("-") === seq);
        if (porSeq)
            tier = porSeq;
        if (!TRILHAS[tier]) {
            tier = igual ? igual[3] : "ND";
            if (igual)
                trilhaHerdada++;
        }
        return [a.semana, area, a.tema, tier];
    });
    const bonus = {};
    const vistasB = new Set();
    bonusLista.forEach((b) => {
        const s = String(Number(String(b.semana).match(/\d+/)[0])).padStart(2, "0"), nomeB = limparTitulo(b.nome);
        if (!nomeB || vistasB.has(s + "|" + normal(nomeB)))
            return;
        vistasB.add(s + "|" + normal(nomeB));
        let usp = Number(b.usp), uni = Number(b.uni), extra = b.extra ? 1 : 0;
        if (!(usp >= 0 && usp <= 3 && uni >= 0 && uni <= 3) || b.usp === undefined) {
            const ref = melhorCorrespondencia(nomeB, BONUS_2026, (x) => x[0]);
            usp = ref ? ref[1] : 0;
            uni = ref ? ref[2] : 0;
            extra = ref && ref[3] ? 1 : 0;
        }
        if (usp > 0 || uni > 0)
            comEstrelas++;
        (bonus[s] || (bonus[s] = [])).push(extra ? [nomeB, usp, uni, 1] : [nomeB, usp, uni]);
    });
    const nomeFinal = String(nome || "").trim() || "Curso importado";
    const curso = { id: "c" + Date.now().toString(36), nome: nomeFinal, inicio: inicio || hojeISO(), crono, bonus };
    const nBonus = Object.values(bonus).reduce((a, l) => a + l.length, 0);
    return { curso, resumo: { semanas: ordemDe(crono).length, aulas: crono.length, bonus: nBonus, comEstrelas, semArea, trilhaHerdada } };
}
/* ============================================================
   ATUALIZAÇÃO — service worker + version.json
   ============================================================ */
const Atualizador = {
    reg: null, esperando: null, _ouvintes: new Set(),
    on(fn) { this._ouvintes.add(fn); return () => this._ouvintes.delete(fn); },
    _emit() { this._ouvintes.forEach((f) => f(!!this.esperando)); },
    async registrar() {
        if (!("serviceWorker" in navigator))
            return;
        try {
            this.reg = await navigator.serviceWorker.register("./sw.js");
            const vigiar = (w) => w && w.addEventListener("statechange", () => {
                if (w.state === "installed" && navigator.serviceWorker.controller) {
                    this.esperando = w;
                    this._emit();
                }
            });
            if (this.reg.waiting && navigator.serviceWorker.controller) {
                this.esperando = this.reg.waiting;
                this._emit();
            }
            this.reg.addEventListener("updatefound", () => vigiar(this.reg.installing));
            let recarregou = false;
            const tinhaVersao = !!navigator.serviceWorker.controller;
            navigator.serviceWorker.addEventListener("controllerchange", () => {
                if ((tinhaVersao || this.pediu) && !recarregou) {
                    recarregou = true;
                    location.reload();
                }
            });
            setInterval(() => this.reg && this.reg.update().catch(() => { }), 60 * 60 * 1000);
        }
        catch { }
    },
    aplicar() { if (this.esperando) {
        this.pediu = true;
        this.esperando.postMessage("PULAR_ESPERA");
    } },
    async verificar() {
        let remota = null;
        try {
            remota = await (await fetch("./version.json?t=" + Date.now(), { cache: "no-store" })).json();
        }
        catch { }
        try {
            if (this.reg)
                await this.reg.update();
        }
        catch { }
        return remota;
    },
};
function useAtualizacao() {
    const [tem, setTem] = useState(!!Atualizador.esperando);
    useEffect(() => Atualizador.on(setTem), []);
    return tem;
}
// data de hoje (São Paulo) que se atualiza sozinha: ao voltar para o app e a cada minuto
function useHoje() {
    const [h, setH] = useState(hojeISO);
    useEffect(() => {
        const f = () => setH(hojeISO());
        const t = setInterval(f, 60 * 1000);
        document.addEventListener("visibilitychange", f);
        return () => { clearInterval(t); document.removeEventListener("visibilitychange", f); };
    }, []);
    return h;
}
const paraRegistro = (i) => ({ id: i.id, tipo: i.tipo, tema: i.tema, rotulo: i.rotulo, peso: i.peso, semana: i.semana });
// baixa um arquivo de texto (backup, CSV); em navegador que não permite, não faz nada
function baixar(nome, texto) {
    try {
        const b = new Blob([texto], { type: "text/plain;charset=utf-8" });
        const a = document.createElement("a");
        a.href = URL.createObjectURL(b);
        a.download = nome;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    }
    catch { }
}
/* ============================================================ */
function App() {
    const [pronto, setPronto] = useState(false);
    const [blocos, setBlocos] = useState([]);
    const [bonus, setBonus] = useState([]);
    const [cfg, setCfg] = useState(DEFAULT_CFG);
    const [registro, setRegistro] = useState({});
    const [adiados, setAdiados] = useState({});
    const [excluidos, setExcluidos] = useState({});
    const [anki, setAnki] = useState({});
    const [bonusAdiado, setBonusAdiado] = useState({});
    const [escala, setEscala] = useState({}); // marcas da escala por dia e meses com escala lançada
    const [questoes, setQuestoes] = useState({}); // registro de questões: id → { em, blocoId, tema, area, banca, feitas, acertos }
    const [curso, setCurso] = useState(null); // curso importado (null = MEDCURSO 2026, do código)
    const [ger, setGer] = useState(0); // geração do estado recebido da sincronização (ver Sync.enviar)
    const [aba, setAba] = useState("semana");
    // botão + some ao rolar para baixo e volta ao rolar para cima (2.9.3): não fica por cima do texto que se está lendo
    const [fabOculto, setFabOculto] = useState(false);
    useEffect(() => {
        let y0 = window.scrollY;
        const f = () => { const y = window.scrollY; if (y < 80 || y < y0 - 6)
            setFabOculto(false);
        else if (y > y0 + 6)
            setFabOculto(true); y0 = y; };
        window.addEventListener("scroll", f, { passive: true });
        return () => window.removeEventListener("scroll", f);
    }, []);
    const hoje = useHoje();
    const segAtual = sabado(hoje);
    const sync = useSync();
    const temAtualizacao = useAtualizacao();
    const atual = useRef(null);
    const ankiRef = useRef({}); // contagens por aula em uso (Anki ou flashcards do app), para os callbacks
    atual.current = { blocos, bonus, cfg, registro, adiados, excluidos, anki, bonusAdiado, escala, questoes, curso };
    const aplicarEstado = useCallback((d, g) => {
        if (g !== undefined)
            setGer(g);
        ativarCurso(d.curso || null);
        setCurso(d.curso || null);
        setCfg(d.cfg);
        setBlocos(d.blocos);
        setBonus(d.bonus);
        setRegistro(d.registro);
        setAdiados(d.adiados);
        setExcluidos(d.excluidos);
        setAnki(d.anki || {});
        setBonusAdiado(d.bonusAdiado || {});
        setEscala(d.escala || {});
        setQuestoes(d.questoes || {});
    }, []);
    useEffect(() => {
        (async () => {
            const d = await load(KEY, null);
            const c = { ...DEFAULT_CFG, ...(d?.cfg || {}) };
            // data de prova nunca editada (ainda a provisória antiga): passa para a provisória da Unifesp
            if (c.provisorio && c.dataProva === "2027-10-24") {
                c.dataProva = DEFAULT_CFG.dataProva;
                c.nomeProva = DEFAULT_CFG.nomeProva;
            }
            const cur = lerCurso(d?.curso);
            ativarCurso(cur);
            setCurso(cur);
            setCfg(c);
            setBlocos(d?.blocos?.length ? d.blocos : seed(c, hoje));
            setBonus(d?.bonus?.length ? d.bonus : seedBonus());
            setRegistro(d?.registro || {});
            setAdiados(d?.adiados || {});
            setExcluidos(d?.excluidos || {});
            setAnki(d?.anki || {});
            setBonusAdiado(d?.bonusAdiado || {});
            setEscala(d?.escala || {});
            setQuestoes(d?.questoes || {});
            setPronto(true);
        })();
        Atualizador.registrar();
    }, []);
    useEffect(() => {
        if (!pronto)
            return;
        Sync.iniciar({ aoReceber: aplicarEstado, obterLocal: () => atual.current });
    }, [pronto]);
    useEffect(() => {
        if (!pronto)
            return;
        const est = { blocos, bonus, cfg, registro, adiados, excluidos, anki, bonusAdiado, escala, questoes, curso };
        save(KEY, est);
        Sync.enviar(est, ger);
    }, [blocos, bonus, cfg, registro, adiados, excluidos, anki, bonusAdiado, escala, questoes, curso, ger, pronto]);
    // o cronograma ativo (variáveis do módulo) acompanha o curso do estado antes de qualquer cálculo do plano
    const cursoAtivo = useMemo(() => ativarCurso(curso), [curso]);
    // Fechar a semana e montar a nova são decisões automáticas: com login, esperam a primeira leitura da nuvem
    // (senão um aparelho que ficou dias fechado fecharia a semana com marcações que outro já sincronizou).
    // Sem internet, ou se a nuvem demorar mais de 15 s, seguem com o que há no aparelho.
    const [esperaVencida, setEsperaVencida] = useState(false);
    useEffect(() => { const id = setTimeout(() => setEsperaVencida(true), 15000); return () => clearTimeout(id); }, []);
    const nuvemPronta = !sync.user || sync.status === "offline" || esperaVencida || Sync.emDia();
    useEffect(() => {
        if (!pronto || !nuvemPronta)
            return;
        const abertas = Object.keys(registro).filter((k) => k < segAtual && !registro[k].fechada);
        if (!abertas.length)
            return;
        const nAd = { ...adiados }, nReg = { ...registro };
        abertas.forEach((k) => {
            const faltam = registro[k].planejados.filter((p) => !registro[k].feitos.includes(p.id));
            faltam.forEach((p) => { nAd[p.id] = (nAd[p.id] || 0) + 1; });
            nReg[k] = { ...registro[k], fechada: true, revisar: faltam.length > 0 };
        });
        setAdiados(nAd);
        setRegistro(nReg);
    }, [pronto, nuvemPronta, segAtual, registro, adiados]);
    const fora = useMemo(() => new Set(excluidos[segAtual] || []), [excluidos, segAtual]);
    const regAtual = registro[segAtual];
    const jaFeito = useMemo(() => {
        const f = new Set(regAtual ? regAtual.feitos : []), l = regAtual ? regAtual.planejados.filter((p) => f.has(p.id)) : [];
        return { pontos: l.reduce((a, p) => a + (p.peso || 0), 0), nRev: l.filter((p) => p.tipo === "revisao").length,
            nBns: l.filter((p) => p.tipo === "bonus").length, ...tempoFeito(regAtual, cfg, hoje) };
    }, [regAtual, cfg.minPorPonto, hoje]);
    const manterSet = useMemo(() => new Set((regAtual && regAtual.manter) || []), [regAtual]);
    // roteiros dos rodízios: a cópia guardada (ou a reserva embutida) já na abertura; o arquivo do repositório é buscado ao
    // abrir, ao voltar ao app (no máximo a cada 10 min) e quando a rede volta
    const [roteiros, setRoteiros] = useState(roteirosGuardados);
    // os cálculos de minutos passam a usar estes roteiros (o tempo livre do campo estudo); a assinatura entra nas
    // dependências do plano, do plano do dia e do motor de cartões, que se refazem quando chega um roteiro com tempo novo
    const assinRoteiros = useMemo(() => definirRoteirosVigentes(roteiros.lista), [roteiros]);
    useEffect(() => {
        let vivo = true, ultima = 0;
        const buscar = async () => {
            if (Date.now() - ultima < 10 * 60e3)
                return;
            ultima = Date.now();
            const r = await buscarRoteiros();
            if (!vivo || !r)
                return;
            setRoteiros((atual) => (r.erro ? { ...atual, erro: r.erro } : r));
        };
        buscar();
        const aoVoltar = () => { if (document.visibilityState === "visible")
            buscar(); };
        const aoReconectar = () => { ultima = 0; buscar(); };
        document.addEventListener("visibilitychange", aoVoltar);
        window.addEventListener("online", aoReconectar);
        return () => { vivo = false; document.removeEventListener("visibilitychange", aoVoltar); window.removeEventListener("online", aoReconectar); };
    }, []);
    const plano = useMemo(() => construir(blocos, bonus, cfg, hoje, adiados, fora, bonusAdiado, jaFeito, manterSet, escala), [blocos, bonus, cfg, hoje, adiados, fora, bonusAdiado, jaFeito, manterSet, escala, cursoAtivo, assinRoteiros]);
    const sem0 = plano.semanas[0];
    // Flashcards no app: abrem do armazenamento do aparelho; o agendamento acompanha retenção, prova, internato e escala
    const vCartoes = useCartoes();
    useEffect(() => { Cartoes.iniciar(); }, []);
    useEffect(() => { Cartoes.definirContexto(cfg, escala); }, [cfg, escala, assinRoteiros]);
    // imagens dos lotes já importados: conferidas com o formato v2 em segundo plano, 15 s depois de abrir (ver Lotes)
    const chaveLotes = cfgCartoes(cfg).chaveLotes || "", assinLotes = JSON.stringify(cfgCartoes(cfg).lotes || {});
    useEffect(() => {
        if (!chaveLotes)
            return;
        const t = setTimeout(() => Lotes.conferirImagens(chaveLotes, JSON.parse(assinLotes)), 15000);
        return () => clearTimeout(t);
    }, [chaveLotes, assinLotes]);
    const cartoesAtivos = cfgCartoes(cfg).ativo && Cartoes.pronto;
    // baralhos do app (para a associação aula → baralho); só muda quando a lista de baralhos muda
    const assinaturaBaralhos = useMemo(() => (cartoesAtivos
        ? [...new Set([...Cartoes.notas.values()].filter((n) => !n.apagada).map((n) => n.baralho))].sort().join("\n") : ""), [cartoesAtivos, vCartoes]);
    const baralhosApp = useMemo(() => (assinaturaBaralhos ? assinaturaBaralhos.split("\n") : []), [assinaturaBaralhos]);
    // baralhos novos dos lotes do Claude: associação automática às aulas, uma vez para cada conjunto de baralhos (vale também
    // para lotes importados antes da 2.6 e para quem não tinha cards antigos no app); só acrescenta, nunca tira
    useEffect(() => {
        if (!pronto || !nuvemPronta || !cartoesAtivos)
            return;
        const decks = [...new Set([...Cartoes.notas.values()].filter((n) => !n.apagada && String(n.origem || "").startsWith("lote:")).map((n) => n.baralho))].sort();
        if (!decks.length)
            return;
        // (a assinatura inclui o mapa: um slug novo no mapa refaz a associação uma vez, mesmo com os baralhos já importados)
        const assin = "v3:" + fnv(decks.join("\n") + "\n" + JSON.stringify(AULAS_DOS_LOTES)).toString(36);
        if (cfgCartoes(cfg).lotesAssociados === assin)
            return;
        setCfg((c) => ({ ...c, ankiMapa: remapearBaralhos(c.ankiMapa || {}, blocos, baralhosDoApp(), slugsDosBaralhos()), cartoes: { ...cfgCartoes(c), lotesAssociados: assin } }));
    }, [pronto, nuvemPronta, cartoesAtivos, assinaturaBaralhos]);
    const mapaEfetivo = useMemo(() => {
        const m = cfg.ankiMapa || {};
        if (!cartoesAtivos || Object.values(m).some((l) => (l || []).length))
            return m;
        return associarBaralhos(blocos, baralhosApp, slugsDosBaralhos());
    }, [cfg.ankiMapa, cartoesAtivos, blocos, baralhosApp]);
    // ordem dos cartões novos: aulas assistidas há pouco primeiro (datas das aulas + associação aula → baralhos)
    useEffect(() => { Cartoes.definirAulas(blocos, mapaEfetivo); }, [blocos, mapaEfetivo]);
    // contagens por aula no mesmo formato da leitura do Anki (marcação automática das revisões do plano)
    const ankiEfetivo = useMemo(() => (cartoesAtivos ? Cartoes.porAula(mapaEfetivo, segAtual) : anki), [cartoesAtivos, vCartoes, mapaEfetivo, segAtual, anki, hoje]);
    ankiRef.current = ankiEfetivo;
    // reserva do dia: cartões que não pertencem às revisões planejadas nesta semana (essas já contam como itens)
    const reservaCartoes = useMemo(() => {
        if (!cartoesAtivos)
            return null;
        const cobertos = new Set();
        (regAtual ? regAtual.planejados : (sem0 ? sem0.itens : [])).forEach((p) => {
            if (p.tipo === "revisao")
                (mapaEfetivo[p.blocoId || String(p.id).split(":")[0]] || []).forEach((d) => cobertos.add(d));
        });
        return Cartoes.previsaoMinutos(hoje, 7, (c) => !cobertos.has(c.nota.baralho));
    }, [cartoesAtivos, vCartoes, regAtual, sem0, mapaEfetivo, hoje]);
    const dias = useMemo(() => planoDosDias(sem0, cfg, escala, hoje, regAtual), [sem0, cfg, escala, hoje, regAtual, assinRoteiros]);
    // tempo diário de flashcards fora das revisões do plano, descontado da meta da semana: a média prevista para os
    // próximos 7 dias (múltiplo de 5 min), revista uma vez por semana, para a meta não mudar a cada resposta
    useEffect(() => {
        if (!pronto || !nuvemPronta || !cartoesAtivos || !reservaCartoes)
            return;
        const cc = cfgCartoes(cfg);
        if (cc.flashSemana === segAtual && cc.minutosForaDoPlano !== undefined)
            return;
        const media = Object.values(reservaCartoes).reduce((s, x) => s + x, 0) / 7, v = Math.round(media / 5) * 5;
        setCfg((c) => ({ ...c, cartoes: { ...cfgCartoes(c), minutosForaDoPlano: v, flashSemana: segAtual } }));
    }, [pronto, nuvemPronta, cartoesAtivos, reservaCartoes, segAtual]);
    const [estudo, setEstudo] = useState(null), [editando, setEditando] = useState(undefined);
    // baralhos sugeridos no editor de cartões: as aulas de hoje e da semana (baralho associado à aula ou área::tema)
    const sugestoesCartao = useMemo(() => {
        const vistos = new Set(), out = [];
        const add = (it) => {
            if (!it || !it.blocoId || it.tipo === "bonus" || vistos.has(it.blocoId))
                return;
            vistos.add(it.blocoId);
            const deck = (mapaEfetivo[it.blocoId] || [])[0] || `${NOME_AREA[it.area] || "Geral"}::${it.tema}`;
            if (!out.some((x) => x.baralho === deck))
                out.push({ rotulo: it.tema, baralho: deck });
        };
        const deHoje = (dias.find((d) => d.data === hoje) || {}).itens || [];
        const itensSem = sem0 ? sem0.itens : [];
        deHoje.forEach(add);
        itensSem.filter((i) => i.tipo === "aula").forEach(add);
        itensSem.forEach(add);
        return out.slice(0, 6);
    }, [dias, sem0, mapaEfetivo, hoje]);
    const estudar = useCallback((filtro, titulo) => setEstudo({ filtro, titulo }), []);
    // O registro da semana acompanha o plano: entra o que passou a caber, sai o que não está mais na semana
    // (o que já foi feito fica). Só depois que a virada terminou de fechar semanas e avançar o extensivo.
    const disputa = useRef({ ids: "", em: 0, ate: 0, n: 0 });
    const viradaPronta = !Object.keys(registro).some((k) => k < segAtual && !registro[k].fechada)
        && (!cfg.semanaBaseSeg || cfg.semanaBaseSeg >= segAtual);
    // com os flashcards do app, a semana nova só abre depois de revisto o tempo deles (senão a meta inicial mudaria logo)
    // (o motor de cartões sempre fica pronto, mesmo sem armazenamento; aí a previsão é zero e a semana abre do mesmo jeito)
    const flashEmDia = !cfgCartoes(cfg).ativo || cfgCartoes(cfg).flashSemana === segAtual;
    useEffect(() => {
        if (!pronto || !sem0 || !viradaPronta || !nuvemPronta)
            return;
        const s = registro[segAtual];
        if (!s) {
            if (!flashEmDia)
                return;
            // meta0: a meta como estava no começo da semana, para comparar com a final se ela mudar (escala, manter...)
            const planejados = sem0.itens.map(paraRegistro);
            setRegistro((r) => ({ ...r, [segAtual]: { planejados, feitos: [], fechada: false, auto: {}, manual: {}, dia: {},
                    meta0: planejados.reduce((a, p) => a + (p.peso || 0), 0) } }));
            return;
        }
        const feitos = new Set(s.feitos), noPlano = new Set(sem0.itens.map((i) => i.id));
        let manter = s.planejados.filter((p) => feitos.has(p.id) || noPlano.has(p.id));
        // Um aparelho ainda na versão anterior devolve o que esta tira, sem parar. Só quando as mesmas remoções
        // voltam 3 vezes em 2 minutos (uma volta isolada é só a nuvem chegando atrasada) o app para de disputar
        // por 10 minutos, até o outro aparelho atualizar.
        const tirar = s.planejados.filter((p) => !manter.includes(p)).map((p) => p.id).sort().join();
        if (tirar) {
            const g = disputa.current, agora = Date.now();
            if (agora < g.ate)
                manter = s.planejados;
            else {
                if (tirar === g.ids && agora - g.em < 120000)
                    g.n++;
                else {
                    g.ids = tirar;
                    g.em = agora;
                    g.n = 1;
                }
                if (g.n > 3) {
                    g.ate = agora + 10 * 60000;
                    manter = s.planejados;
                }
            }
        }
        const tem = new Set(manter.map((p) => p.id));
        const novas = sem0.itens.filter((i) => !tem.has(i.id)).map(paraRegistro);
        if (!novas.length && manter.length === s.planejados.length)
            return;
        setRegistro((r) => ({ ...r, [segAtual]: { ...r[segAtual], planejados: [...manter, ...novas] } }));
    }, [pronto, sem0, registro, segAtual, viradaPronta, nuvemPronta, flashEmDia]);
    // origem: "manual" (toque do usuário) ou "auto" (leitura do Anki)
    const concluir = useCallback((item, origem = "manual") => {
        setRegistro((r) => {
            const s = r[segAtual] || { planejados: [], feitos: [], fechada: false };
            const auto = { ...(s.auto || {}) }, manual = { ...(s.manual || {}) };
            if (item.tipo === "revisao") {
                if (origem === "auto") {
                    auto[item.id] = Date.now();
                    delete manual[item.id];
                }
                else {
                    manual[item.id] = { v: true };
                    delete auto[item.id];
                }
            }
            if (s.feitos.includes(item.id))
                return { ...r, [segAtual]: { ...s, auto, manual } };
            // marcar também degraus anteriores da mesma aula que estejam no checklist
            const antes = item.blocoId ? s.planejados
                .filter((p) => String(p.id).startsWith(item.blocoId + ":")
                && Number(String(p.id).split(":")[1]) < item.etapaItem && !s.feitos.includes(p.id))
                .map((p) => p.id) : [];
            // dia em que cada item foi feito: o plano de hoje desconta o que você já fez hoje
            const dia = { ...(s.dia || {}) };
            [...antes, item.id].forEach((id) => { dia[id] = hoje; });
            return { ...r, [segAtual]: { ...s, auto, manual, dia, feitos: [...s.feitos, ...antes, item.id] } };
        });
        setAdiados((a) => { if (!a[item.id])
            return a; const n = { ...a }; delete n[item.id]; return n; });
        if (item.tipo === "bonus")
            setBonus((bs) => bs.map((x) => x.id === item.id ? { ...x, feito: true } : x));
        else
            setBlocos((bs) => bs.map((b) => (b.id === item.blocoId ? avancarBloco(b, item.etapaItem, hoje) : b)));
    }, [segAtual, hoje]);
    // parte de um item dividido entre dias (aula maior que o tempo do dia): guarda os minutos feitos hoje; o item só
    // conta como feito (e dá os pontos) quando a última parte é concluída
    const concluirParte = useCallback((item) => {
        setRegistro((r) => {
            const s = r[segAtual] || { planejados: [], feitos: [], fechada: false };
            if (s.feitos.includes(item.id))
                return r;
            const parcial = { ...(s.parcial || {}) }, p = { ...(parcial[item.id] || {}) };
            p[hoje] = (Number(p[hoje]) || 0) + Math.max(0, Math.round(item.minutos || 0));
            parcial[item.id] = p;
            return { ...r, [segAtual]: { ...s, parcial } };
        });
    }, [segAtual, hoje]);
    const desfazerPartes = useCallback((item) => {
        setRegistro((r) => {
            const s = r[segAtual];
            if (!s || !s.parcial || !s.parcial[item.id])
                return r;
            const parcial = { ...s.parcial };
            delete parcial[item.id];
            return { ...r, [segAtual]: { ...s, parcial } };
        });
    }, [segAtual]);
    // modo: "pendencia" devolve ao checklist da semana; "remover" tira a meta desta semana
    const desfazer = useCallback((entrada, modo, origem = "manual") => {
        setRegistro((r) => {
            const s = r[segAtual];
            if (!s)
                return r;
            const [bid, et] = String(entrada.id).split(":");
            const feitos = s.feitos.filter((x) => x !== entrada.id
                && !(et !== undefined && String(x).split(":")[0] === bid && Number(String(x).split(":")[1]) > Number(et)));
            const planejados = modo === "remover" ? s.planejados.filter((p) => p.id !== entrada.id) : s.planejados;
            const manter = modo === "remover" && s.manter ? s.manter.filter((x) => x !== entrada.id) : s.manter;
            const auto = { ...(s.auto || {}) }, manual = { ...(s.manual || {}) }, dia = { ...(s.dia || {}) };
            delete auto[entrada.id];
            Object.keys(dia).forEach((x) => { if (!feitos.includes(x))
                delete dia[x]; });
            if (entrada.tipo === "revisao") {
                // desmarcação manual vale até haver revisão nova no Anki daquele baralho
                const st = (ankiRef.current || {})[String(entrada.id).split(":")[0]];
                if (origem === "manual")
                    manual[entrada.id] = { v: false, rev: st ? st.rev : 0 };
                else
                    delete manual[entrada.id];
            }
            return { ...r, [segAtual]: { ...s, feitos, planejados, auto, manual, dia, ...(manter ? { manter } : {}) } };
        });
        if (modo === "remover")
            setExcluidos((e) => ({ ...e, [segAtual]: [...(e[segAtual] || []), entrada.id] }));
        if (entrada.tipo === "bonus")
            setBonus((bs) => bs.map((x) => x.id === entrada.id ? { ...x, feito: false } : x));
        else {
            const [blocoId, e] = String(entrada.id).split(":");
            const et = Number(e);
            setBlocos((bs) => bs.map((b) => (b.id === blocoId ? voltarBloco(b, et) : b)));
        }
    }, [segAtual]);
    // Painel da virada: registra na semana que fechou o que foi feito e ficou sem marcar.
    // Desfaz o adiamento que o fechamento aplicou e avança o tema com a data do último dia daquela semana.
    const pendentesDaVirada = useMemo(() => {
        const anterior = addDays(segAtual, -7);
        const k = Object.keys(registro).sort().find((x) => {
            const r = registro[x];
            // semanas fechadas antes desta versão (sem a marca) só entram se forem a imediatamente anterior
            return x < segAtual && r.fechada && (r.revisar === true || (r.revisar === undefined && x === anterior));
        });
        if (!k)
            return null;
        const r = registro[k], bl = Object.fromEntries(blocos.map((b) => [b.id, b])), bx = Object.fromEntries(bonus.map((b) => [b.id, b]));
        const aberto = (p) => {
            if (r.feitos.includes(p.id))
                return false;
            if (p.tipo === "bonus")
                return !!bx[p.id] && !bx[p.id].feito;
            const [bid, e] = String(p.id).split(":");
            return !!bl[bid] && bl[bid].etapa <= Number(e);
        };
        return { k, itens: r.planejados.filter(aberto) };
    }, [registro, blocos, bonus, segAtual]);
    const fecharVirada = useCallback((k, ids) => {
        const r0 = atual.current.registro[k];
        if (!r0)
            return;
        // marcar um degrau inclui os anteriores do mesmo tema que estavam na semana
        const todos = new Set(ids);
        ids.forEach((id) => {
            const [bid, e] = String(id).split(":");
            r0.planejados.forEach((p) => {
                const [pb, pe] = String(p.id).split(":");
                if (e !== undefined && pb === bid && Number(pe) < Number(e) && !r0.feitos.includes(p.id))
                    todos.add(p.id);
            });
        });
        const lista = [...todos], quando = addDays(k, 6) < hoje ? addDays(k, 6) : hoje;
        setRegistro((r) => {
            const dia = { ...(r[k].dia || {}) };
            lista.forEach((id) => { if (!dia[id])
                dia[id] = quando; });
            return { ...r, [k]: { ...r[k], revisar: false, dia, feitos: [...new Set([...r[k].feitos, ...lista])] } };
        });
        if (!lista.length)
            return;
        setAdiados((a) => {
            const n = { ...a };
            lista.forEach((id) => { if (n[id] > 1)
                n[id]--;
            else
                delete n[id]; });
            return n;
        });
        setBonus((bs) => bs.map((x) => (todos.has(x.id) ? { ...x, feito: true } : x)));
        setBlocos((bs) => bs.map((b) => {
            const es = lista.filter((id) => String(id).split(":")[0] === b.id).map((id) => Number(String(id).split(":")[1]));
            return es.length ? avancarBloco(b, Math.max(...es), quando) : b;
        }));
    }, [hoje]);
    // se tudo da semana que fechou já foi resolvido (p. ex. em outro aparelho), o painel nem aparece
    useEffect(() => {
        if (pronto && pendentesDaVirada && !pendentesDaVirada.itens.length)
            fecharVirada(pendentesDaVirada.k, []);
    }, [pronto, pendentesDaVirada, fecharVirada]);
    const [viradaDepois, setViradaDepois] = useState(false);
    useEffect(() => { setViradaDepois(false); }, [segAtual]);
    // Escolha dos assuntos que ficam nesta semana (2ª etapa do painel da virada, ou aberta pelo checklist):
    // o que sobrou da semana passada e foi para depois, e o que dá para adiantar das duas semanas seguintes.
    const [manterAberto, setManterAberto] = useState(false);
    const candidatosManter = useMemo(() => {
        if (!regAtual)
            return { sobras: [], proximas: [], mantidos: [] };
        const ant = Object.keys(registro).filter((k) => k < segAtual).sort().pop(), ra = ant && registro[ant];
        const sobra = new Set(ra ? ra.planejados.filter((p) => !ra.feitos.includes(p.id)).map((p) => p.id) : []);
        const sobras = [], proximas = [], mantidos = [];
        plano.semanas.forEach((sm, i) => sm.itens.forEach((it) => {
            if (it.fixado) {
                mantidos.push(it);
                return;
            }
            if (i === 0 || !it.fixavel)
                return;
            if (sobra.has(it.id))
                sobras.push(it);
            else if (i <= 2)
                proximas.push(it);
        }));
        return { sobras, proximas, mantidos };
    }, [plano, registro, segAtual, regAtual]);
    const salvarManter = useCallback((ids) => {
        setRegistro((r) => r[segAtual] ? { ...r, [segAtual]: { ...r[segAtual], manter: ids, manterPerguntado: true } } : r);
        setManterAberto(false);
    }, [segAtual]);
    const passoVirada = !!(pendentesDaVirada && pendentesDaVirada.itens.length);
    const perguntarManter = viradaPronta && !!regAtual && !regAtual.manterPerguntado
        && candidatosManter.sobras.length + candidatosManter.proximas.length > 0;
    // Mapa: correção do estado de um tema. Não conta pontos na semana, mas mantém checklist e adiadas coerentes.
    const recuar = useCallback((id) => {
        const b = atual.current.blocos.find((x) => x.id === id);
        if (!b || b.etapa === 0)
            return;
        const et = b.etapa - 1;
        const novos = atual.current.blocos.map((x) => (x.id === id ? voltarBloco(x, et) : x));
        atual.current.blocos = novos;
        setBlocos(novos);
        setRegistro((r) => {
            const s = r[segAtual];
            if (!s)
                return r;
            const feitos = s.feitos.filter((x) => !(String(x).split(":")[0] === id && Number(String(x).split(":")[1]) >= et));
            return feitos.length === s.feitos.length ? r : { ...r, [segAtual]: { ...s, feitos } };
        });
    }, [segAtual]);
    const avancar = useCallback((id) => {
        const b = atual.current.blocos.find((x) => x.id === id);
        if (!b || b.etapa >= CONCLUIDO)
            return;
        const novos = atual.current.blocos.map((x) => (x.id === id ? avancarBloco(x, x.etapa, hoje) : x));
        atual.current.blocos = novos;
        setBlocos(novos);
        setAdiados((a) => { const k = id + ":" + b.etapa; if (!a[k])
            return a; const n = { ...a }; delete n[k]; return n; });
    }, [hoje]);
    // Escala do mês: marca um dia (pd, pn, fo, se ou "" para limpar). Marcar qualquer dia dá a escala daquele mês
    // como lançada: a partir daí os dias sem marca valem como dias comuns, sem o desconto de plantões esperados.
    const marcarDia = useCallback((data, marca) => setEscala((e) => {
        const n = { ...e };
        if (marca)
            n[data] = marca;
        else
            delete n[data];
        n[data.slice(0, 7)] = 1;
        return n;
    }), []);
    const confirmarMes = useCallback((mes, v) => setEscala((e) => { const n = { ...e }; if (v)
        n[mes] = 1;
    else
        delete n[mes]; return n; }), []);
    // registro de questões (id por semana e item, para que registrar de novo corrija em vez de duplicar)
    const registrarQuestoes = useCallback((id, rec) => setQuestoes((q) => {
        const n = { ...q };
        if (rec)
            n[id] = { ...rec, em: rec.em || hojeISO() };
        else
            delete n[id];
        return n;
    }), []);
    // Troca de curso: o progresso do cronograma anterior vai para um backup (baixado na hora) e o novo começa do
    // zero na semana do início. Histórico semanal, escala, questões e ajustes continuam.
    const trocarCurso = useCallback((novo) => {
        const est = atual.current;
        baixar("estudos-backup-antes-da-troca.json", JSON.stringify({ versao: 9, exportadoEm: hojeISO(), ...est }, null, 2));
        ativarCurso(novo);
        // curso já começado: a semana atual é a que corresponde a hoje (as anteriores entram como vistas, como no
        // "Recalcular estado das semanas"; o Mapa corrige o que não foi visto)
        const base = sabado(novo.inicio), seg = sabado(hojeISO()), passos = Math.max(0, Math.floor(diffDays(base, seg) / 7));
        const c = { ...est.cfg, semanaAtual: semanaDepoisDe(ORDEM_SEMANAS[0] || 1, passos), semanaBaseSeg: passos ? seg : base,
            ankiMapa: {}, ankiLeitor: null, somenteAulas: [], pendentesForcados: [] };
        setCurso(novo);
        setCfg(c);
        setBlocos(seed(c, hojeISO()));
        setBonus(seedBonus());
        setAdiados({});
        setBonusAdiado({});
        setAnki({});
    }, []);
    // A semana do extensivo avança junto com o calendário, sem precisar editar nada.
    useEffect(() => {
        if (!pronto || !cfg.semanaBaseSeg)
            return;
        const passos = Math.floor(diffDays(cfg.semanaBaseSeg, segAtual) / 7);
        if (passos <= 0)
            return;
        const nova = semanaDepoisDe(cfg.semanaAtual, passos);
        setCfg((c) => ({ ...c, semanaAtual: nova, semanaBaseSeg: segAtual }));
    }, [pronto, segAtual, cfg.semanaAtual, cfg.semanaBaseSeg]);
    // Troca das aulas bônus da semana: as escolhidas saem para o fim da fila e entram
    // outras, do mesmo nível de estrelas enquanto houver.
    const marcarPerguntado = useCallback(() => setRegistro((r) => {
        const s = r[segAtual];
        if (!s || s.bonusPerguntado)
            return r;
        return { ...r, [segAtual]: { ...s, bonusPerguntado: true } };
    }), [segAtual]);
    const trocarBonus = useCallback((ids) => {
        if (!ids.length) {
            marcarPerguntado();
            return;
        }
        const volta = addDays(segAtual, 7 * Math.max(1, cfg.semanasAdiamentoBonus));
        setBonusAdiado((b) => { const n = { ...b }; ids.forEach((id) => { n[id] = volta; }); return n; });
        setRegistro((r) => {
            const s = r[segAtual];
            if (!s)
                return r;
            return { ...r, [segAtual]: { ...s, bonusPerguntado: true,
                    planejados: s.planejados.filter((p) => !ids.includes(p.id)),
                    feitos: s.feitos.filter((x) => !ids.includes(x)) } };
        });
    }, [segAtual, cfg.semanasAdiamentoBonus, marcarPerguntado]);
    // leitura do Anki (só no aparelho em que ela foi ativada; as contagens chegam aos outros pela sincronização)
    const [ankiMsg, setAnkiMsg] = useState("");
    const [locAnki, setLocAnkiEstado] = useState(ankiLocal);
    const setLocAnki = useCallback((o) => { const n = { ...ankiLocal(), ...o }; salvarAnkiLocal(n); setLocAnkiEstado(n); }, []);
    const ankiEmCurso = useRef(null), ankiUltima = useRef({ fim: 0, assinatura: null, em: 0 });
    // opc.manual: tocou no botão (pode pedir permissão; passa a vez de leitura para este aparelho)
    // opc.arquivo: arquivo escolhido ou compartilhado
    const lerAnki = useCallback(async (opc = {}) => {
        const explicito = !!(opc.manual || opc.arquivo);
        // uma leitura por vez: a automática desiste; a pedida espera a que está em andamento
        while (ankiEmCurso.current) {
            if (!explicito)
                return false;
            await ankiEmCurso.current.catch(() => { });
        }
        const tarefa = (async () => {
            const loc = ankiLocal(), fonte = opc.arquivo ? "arquivo" : fonteAnki(loc), cfg0 = atual.current.cfg;
            if (cfgCartoes(cfg0).ativo) {
                if (explicito)
                    setAnkiMsg("Os flashcards do app estão ativos: a leitura do Anki está desligada. Para trazer cartões do Anki, use Cartões › Importar do Anki.");
                return false;
            }
            if (!loc.ativo && !opc.arquivo)
                return false;
            if (fonte === "arquivo" && !opc.arquivo)
                return false; // arquivo: só quando você escolhe um
            if (!explicito && outroLeitor(cfg0))
                return false; // outro aparelho está lendo o Anki
            const u = ankiUltima.current;
            if (!explicito && Date.now() - u.fim < (fonte === "conectar" ? 60e3 : 5e3))
                return false;
            try {
                let r, quando = Date.now(), origem = "AnkiConnect", parcial = false;
                if (fonte === "conectar") {
                    const mapa = cfg0.ankiMapa || {};
                    if (!Object.keys(mapa).some((k) => (mapa[k] || []).length)) {
                        setAnkiMsg("Nenhum baralho associado ainda.");
                        return false;
                    }
                    r = await Anki.ler(loc.url, mapa, Math.min(365, diffDays(sabado(hojeISO()), hojeISO()) + 1));
                }
                else {
                    if (explicito)
                        setAnkiMsg("Lendo a coleção do Anki…");
                    // pasta sem mudança desde a última leitura (há menos de 10 min): nada a fazer
                    const anterior = !explicito && Date.now() - u.em < 10 * 60e3 ? u.assinatura : null;
                    const leitura = opc.arquivo ? await AnkiLocal.lerArquivo(opc.arquivo) : await AnkiLocal.lerPasta(!!opc.manual, anterior);
                    if (leitura.inalterado)
                        return false;
                    const atualMapa = atual.current.cfg.ankiMapa || {};
                    const tinhaMapa = Object.values(atualMapa).some((l) => (l || []).length);
                    const res = await AnkiLocal.processar(leitura, (nomes) => (tinhaMapa ? atualMapa : associarAutomatico(atual.current.blocos, nomes)));
                    parcial = !!leitura.parcial;
                    // associação automática: só é gravada com a coleção inteira e com a nuvem já recebida (senão poderia
                    // substituir, na sincronização, a associação ajustada em outro aparelho)
                    const nuvemEmDia = Sync.emDia();
                    if (!tinhaMapa && !parcial && nuvemEmDia)
                        setCfg((c) => ({ ...c, ankiMapa: res.mapa }));
                    setLocAnki({ ...(parcial ? {} : { baralhos: res.baralhos }), ...(opc.arquivo && !loc.ativo ? { ativo: true, fonte: "arquivo" } : {}) });
                    if (leitura.assinatura)
                        ankiUltima.current = { ...ankiUltima.current, assinatura: leitura.assinatura, em: Date.now() };
                    r = res.contagens;
                    quando = leitura.quando;
                    origem = leitura.origem;
                }
                // leitura mais antiga (arquivo velho) não sobrescreve uma mais nova; data no futuro já gravada não vale
                const limite = Date.now() + 5 * 60e3, ant = atual.current.anki || {};
                const vale = (a, k) => !a[k] || !(a[k].em <= limite) || !(a[k].em > r[k].em);
                const chaves = Object.keys(r), novas = chaves.filter((k) => vale(ant, k));
                if (chaves.length && !novas.length) {
                    const recente = Math.max(...chaves.map((k) => ant[k].em));
                    setAnkiMsg(`Este arquivo é de ${horaCurta(quando)}, anterior à última leitura (${horaCurta(recente)}): nada mudou.`);
                    return false;
                }
                setAnki((a) => { const n = { ...a }; Object.keys(r).forEach((k) => { if (vale(a, k))
                    n[k] = r[k]; }); return n; });
                // este aparelho passa a ser o da vez (automática: só se ninguém estava; pedida: sempre)
                const dono = atual.current.cfg.ankiLeitor;
                if (!dono || (explicito && dono.id !== idAparelho()))
                    setCfg((c) => ({ ...c, ankiLeitor: { id: idAparelho(), nome: nomeAparelho() } }));
                setAnkiMsg(parcial
                    ? `Pacote de baralho (.apkg): atualizadas só as ${novas.length} aulas dos baralhos dele. Para todas, exporte a coleção (.colpkg).`
                    : `Última leitura (${origem}): ${horaCurta(quando)}.`);
                return true;
            }
            catch (e) {
                if (e.semPermissao && !opc.manual)
                    setAnkiMsg(/Reconecte/.test(e.message) ? e.message : "Toque em “Ler do Anki” para atualizar as contagens.");
                else
                    setAnkiMsg(e.name === "AbortError" ? "Leitura cancelada." : e.message);
                return false;
            }
            finally {
                ankiUltima.current = { ...ankiUltima.current, fim: Date.now() };
            }
        })();
        ankiEmCurso.current = tarefa;
        try {
            return await tarefa;
        }
        finally {
            if (ankiEmCurso.current === tarefa)
                ankiEmCurso.current = null;
        }
    }, [setLocAnki]);
    useEffect(() => {
        if (!pronto)
            return;
        if (!/[?&]anki-compartilhado/.test(location.search))
            lerAnki(); // aberto pelo compartilhamento: lê o arquivo recebido
        // AnkiConnect: a cada 5 min; pasta do AnkiDroid: ao abrir e ao voltar para o app (por exemplo, vindo do AnkiDroid)
        const t = setInterval(() => { if (document.visibilityState === "visible" && fonteAnki(ankiLocal()) === "conectar")
            lerAnki(); }, 5 * 60 * 1000);
        const v = () => { if (document.visibilityState === "visible")
            lerAnki(); };
        document.addEventListener("visibilitychange", v);
        return () => { clearInterval(t); document.removeEventListener("visibilitychange", v); };
    }, [pronto, lerAnki]);
    // botão voltar (ver Voltar): sem nada aberto por cima, volta para a Semana; nunca sai do app
    useEffect(() => {
        try {
            history.scrollRestoration = "manual";
        }
        catch { /* navegador antigo */ }
        const nivel = () => (history.state && history.state.voltarGuarda) || 0;
        let atualN = nivel();
        const repor = () => {
            if (nivel() >= GUARDAS_VOLTAR)
                return;
            for (let g = nivel() + 1; g <= GUARDAS_VOLTAR; g++)
                history.pushState({ voltarGuarda: g }, "");
            atualN = GUARDAS_VOLTAR;
        };
        const aoVoltar = () => {
            const n = nivel(), avancou = n > atualN;
            atualN = n;
            if (avancou)
                return; // "avançar" do navegador para uma guarda: nada a fazer
            const t = Voltar.topo();
            if (t)
                t.fn();
            else {
                setAba("semana");
                window.scrollTo(0, 0);
            }
        };
        // uma guarda já na abertura: o Chrome pode pulá-la (ainda sem toque), mas não custa
        if (nivel() === 0) {
            history.pushState({ voltarGuarda: 1 }, "");
            atualN = 1;
        }
        window.addEventListener("pointerdown", repor, true);
        window.addEventListener("keydown", repor, true);
        window.addEventListener("popstate", aoVoltar);
        return () => { window.removeEventListener("pointerdown", repor, true); window.removeEventListener("keydown", repor, true); window.removeEventListener("popstate", aoVoltar); };
    }, []);
    // link da chave dos lotes do Claude (#chave-lotes=…): a chave fica na configuração (vale para todos os aparelhos)
    // e sai do endereço; o trecho depois do # não vai para o servidor
    useEffect(() => {
        if (!pronto)
            return;
        const m = location.hash.match(/chave-lotes=([\w-]{16,})/);
        if (!m)
            return;
        history.replaceState(null, "", location.pathname + location.search);
        setCfg((c) => ({ ...c, cartoes: { ...((c && c.cartoes) || {}), chaveLotes: m[1] } }));
        setAba("cartoes");
    }, [pronto]);
    // arquivo compartilhado com o app (AnkiDroid › Exportar › compartilhar): o service worker o guarda e abre o app
    useEffect(() => {
        if (!pronto || !/[?&]anki-compartilhado/.test(location.search))
            return;
        history.replaceState(null, "", location.pathname);
        (async () => {
            try {
                const c = await caches.open("anki-compartilhado"), r = await c.match("./arquivo");
                if (!r)
                    return;
                const f = new File([await r.blob()], decodeURIComponent(r.headers.get("x-nome") || "anki"), { lastModified: Number(r.headers.get("x-data")) || Date.now() });
                await c.delete("./arquivo");
                setAba("semana");
                lerAnki({ arquivo: f, manual: true });
            }
            catch (e) {
                setAnkiMsg(e.message);
            }
        })();
    }, [pronto, lerAnki]);
    // Mantém as revisões de flashcards de acordo com o Anki, nos dois sentidos:
    //  - marca quando o baralho zerou e houve revisão desde sábado;
    //  - desmarca (volta às pendências) se uma leitura posterior mostrar cartões vencidos de novo.
    // O que você marcou ou desmarcou à mão nesta semana prevalece sobre a leitura automática.
    const ankiVisto = useRef(new Set());
    useEffect(() => {
        if (!pronto || !cfg.ankiAuto || !sem0)
            return;
        const s = registro[segAtual];
        if (!s)
            return;
        const inicio = parse(segAtual).getTime();
        const feitosSem = new Set(s.feitos || []), auto = s.auto || {}, manual = s.manual || {};
        sem0.itens.forEach((it) => {
            if (it.tipo !== "revisao" || feitosSem.has(it.id))
                return;
            const st = ankiEfetivo[it.blocoId], chave = it.id + ":m:" + (st && st.em), m = manual[it.id];
            if (!st || ankiVisto.current.has(chave))
                return;
            if (m && m.v === false && !(st.rev > (m.rev || 0)))
                return; // desmarcado à mão e sem revisão nova
            if (st.em >= inicio && st.total > 0 && st.pend === 0 && st.rev > 0) {
                ankiVisto.current.add(chave);
                concluir(it, "auto");
            }
        });
        s.planejados.forEach((p) => {
            if (p.tipo !== "revisao" || !feitosSem.has(p.id) || !auto[p.id] || (manual[p.id] && manual[p.id].v === true))
                return;
            const st = ankiEfetivo[String(p.id).split(":")[0]], chave = p.id + ":d:" + (st && st.em);
            if (!st || ankiVisto.current.has(chave))
                return;
            if (st.em > auto[p.id] && st.pend > 0) {
                ankiVisto.current.add(chave);
                desfazer(p, "pendencia", "auto");
            }
        });
    }, [pronto, ankiEfetivo, sem0, registro, segAtual, cfg.ankiAuto, concluir, desfazer]);
    if (!pronto)
        return React.createElement("div", { style: { padding: 24, fontFamily: SANS, color: C.ink2 } }, "Carregando\u2026");
    // ordem pelo uso: o dia a dia (Semana, Cartões), o planejamento (Plano), o acompanhamento (Mapa, Bônus) e os ajustes
    const abas = [["semana", "Semana"], ["cartoes", "Cartões"], ["plano", "Plano"], ["mapa", "Mapa"], ["bonus", "Bônus"], ["dados", "Dados"]];
    return (React.createElement("div", { style: { fontFamily: SANS, background: C.base, color: C.ink, minHeight: "100vh" } },
        temAtualizacao && (React.createElement("div", { style: { background: C.acentoSuave, borderBottom: `1px solid ${C.acento}`, padding: "10px 14px",
                display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 } },
            React.createElement("span", { style: { fontSize: 13, color: C.ink } }, "Nova vers\u00E3o dispon\u00EDvel."),
            React.createElement("button", { onClick: () => Atualizador.aplicar(), style: { background: C.acento, color: C.base, border: "none",
                    padding: "7px 14px", fontSize: 13, fontWeight: 600, cursor: "pointer", fontFamily: SANS } }, "Atualizar"))),
        manterAberto || (!viradaDepois && !passoVirada && perguntarManter)
            ? React.createElement(PainelManter, { seg: segAtual, sem: sem0, candidatos: candidatosManter, salvar: salvarManter, depois: () => { if (manterAberto)
                    setManterAberto(false);
                else
                    setViradaDepois(true); } })
            : !viradaDepois && passoVirada && (React.createElement(PainelVirada, { k: pendentesDaVirada.k, itens: pendentesDaVirada.itens, fechar: fecharVirada, depois: () => setViradaDepois(true) })),
        aba === "semana"
            ? React.createElement(Cabecalho, { plano: plano, cfg: cfg, blocos: blocos, hoje: hoje, registro: registro, segAtual: segAtual, sync: sync, curso: curso })
            : React.createElement(CabecalhoCompacto, { titulo: (abas.find(([k]) => k === aba) || [])[1], cfg: cfg, registro: registro, segAtual: segAtual, sync: sync, curso: curso }),
        React.createElement("div", { style: { padding: "0 14px calc(150px + env(safe-area-inset-bottom))" } },
            aba === "semana" && React.createElement(Semana, { plano: plano, cfg: cfg, registro: registro, segAtual: segAtual, concluir: concluir, desfazer: desfazer, partes: { concluir: concluirParte, desfazer: desfazerPartes }, anki: ankiEfetivo, trocarBonus: trocarBonus, manterBonus: marcarPerguntado, bonusAdiado: bonusAdiado, abrirManter: regAtual ? () => setManterAberto(true) : null, dias: dias, hoje: hoje, questoes: questoes, registrarQuestoes: registrarQuestoes, irParaEscala: () => setAba("plano"), setCfg: setCfg, roteiros: roteiros.lista, flash: cartoesAtivos ? { estudar: () => estudar(null, "Todos os baralhos") } : null, leitorAnki: !cartoesAtivos && locAnki.ativo ? { fonte: fonteAnki(locAnki), msg: ankiMsg, ler: lerAnki, dono: (outroLeitor(cfg) || {}).nome } : null }),
            aba === "plano" && React.createElement(PlanoSemanal, { plano: plano, segAtual: segAtual, cfg: cfg, escala: escala, hoje: hoje, marcarDia: marcarDia, confirmarMes: confirmarMes, irParaDados: () => setAba("dados") }),
            aba === "cartoes" && React.createElement(PainelCartoes, { cfg: cfg, setCfg: setCfg, estudar: estudar, editar: (n) => setEditando(n), blocos: blocos }),
            React.createElement(AvaliacoesAuto, { cfg: cfg }),
            aba === "bonus" && React.createElement(Bonus, { bonus: bonus, cfg: cfg, setCfg: setCfg, toggle: (id) => setBonus((bs) => bs.map((x) => x.id === id ? { ...x, feito: !x.feito } : x)) }),
            aba === "mapa" && React.createElement(Mapa, { blocos: blocos, recuar: recuar, avancar: avancar, cfg: cfg, adiados: adiados, questoes: questoes, registrarQuestoes: registrarQuestoes }),
            aba === "dados" && React.createElement(Dados, { estado: atual.current, aplicarEstado: aplicarEstado, setCfg: setCfg, setBlocos: setBlocos, setAdiados: setAdiados, plano: plano, hoje: hoje, sync: sync, lerAnki: lerAnki, ankiMsg: ankiMsg, locAnki: cartoesAtivos ? { ...locAnki, baralhos: baralhosApp } : locAnki, setLocAnki: setLocAnki, trocarCurso: trocarCurso, roteiros: roteiros })),
        estudo && React.createElement(TelaEstudo, { filtro: estudo.filtro, titulo: estudo.titulo, fechar: () => setEstudo(null), editar: (n) => setEditando(n) }),
        editando !== undefined && React.createElement(EditorNota, { key: editando ? editando.id : "nova", nota: editando, fechar: () => setEditando(undefined), sugestoes: sugestoesCartao }),
        !estudo && editando === undefined && aba !== "dados" && aba !== "mapa" && React.createElement("button", { "aria-label": "Novo flashcard", onClick: () => setEditando(null), tabIndex: fabOculto ? -1 : 0, "aria-hidden": fabOculto || undefined, style: { position: "fixed", right: 16, bottom: "calc(76px + env(safe-area-inset-bottom))", zIndex: 25, width: 52, height: 52, borderRadius: 26, border: "none", cursor: "pointer",
                background: C.acento, color: C.noite, fontSize: 30, lineHeight: 1, fontFamily: SANS, boxShadow: "0 4px 14px rgba(0,0,0,0.32)",
                transition: "transform .2s, opacity .2s", transform: fabOculto ? "translateY(90px)" : "none", opacity: fabOculto ? 0 : 1,
                pointerEvents: fabOculto ? "none" : "auto" } }, "+"),
        React.createElement("nav", { style: { position: "fixed", bottom: 0, left: 0, right: 0, display: "flex", background: C.surface, borderTop: `1px solid ${C.line}`, zIndex: 20,
                paddingBottom: "env(safe-area-inset-bottom)" } }, abas.map(([k, l]) => (React.createElement("button", { key: k, onClick: () => { setAba(k); window.scrollTo(0, 0); }, "aria-current": aba === k ? "page" : undefined, style: {
                flex: 1, minHeight: 58, padding: "7px 2px 8px", border: "none", background: "none", fontFamily: SANS, fontSize: 12,
                cursor: "pointer", color: aba === k ? C.acento : C.ink2, fontWeight: aba === k ? 650 : 450, display: "flex", flexDirection: "column",
                alignItems: "center", justifyContent: "center", gap: 3,
                borderTop: aba === k ? `2px solid ${C.acento}` : "2px solid transparent", marginTop: -1
            } },
            React.createElement(IconeAba, { k: k }),
            l))))));
}
/* ---------- CABEÇALHO ---------- */
// ícones da barra inferior (traço, na cor do texto da aba)
const ICONES_ABA = {
    semana: "M4 6.5h2.2M4 12h2.2M4 17.5h2.2M9.5 6.5H20M9.5 12H20M9.5 17.5H20",
    cartoes: "M7.5 4.5h11a1.5 1.5 0 0 1 1.5 1.5v9.5M4 8.5a1.5 1.5 0 0 1 1.5-1.5h10A1.5 1.5 0 0 1 17 8.5v10a1.5 1.5 0 0 1-1.5 1.5h-10A1.5 1.5 0 0 1 4 18.5z",
    plano: "M4.5 6.5h15v13h-15zM4.5 10.5h15M8.5 4v4M15.5 4v4",
    mapa: "M4 19.5V13M9.3 19.5V9M14.7 19.5V11.5M20 19.5V5",
    bonus: "M12 4.5l2.3 4.7 5.2.7-3.8 3.6.9 5.1L12 16.2l-4.6 2.4.9-5.1-3.8-3.6 5.2-.7z",
    dados: "M5 7h8M17 7h2M5 12h2M11 12h8M5 17h10M19 17h0M15 5v4M9 10v4M17 15v4",
};
const IconeAba = ({ k }) => (React.createElement("svg", { width: "22", height: "22", viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: "1.7", strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": "true" },
    React.createElement("path", { d: ICONES_ABA[k] })));
// fora da Semana: uma linha só, fixa no alto (semana, sincronização e pontos), para o conteúdo começar logo
function CabecalhoCompacto({ titulo, cfg, registro, segAtual, sync, curso }) {
    const naoComecou = !!cfg.semanaBaseSeg && cfg.semanaBaseSeg > segAtual;
    const s = registro[segAtual] || { planejados: [], feitos: [] };
    const total = s.planejados.reduce((a, p) => a + (p.peso || 0), 0);
    const feitos = s.planejados.filter((p) => s.feitos.includes(p.id)).reduce((a, p) => a + (p.peso || 0), 0);
    const [t, cor] = (sync && ROTULO_SYNC[sync.status]) || ROTULO_SYNC.local;
    return (React.createElement("header", { style: { position: "sticky", top: 0, zIndex: 15, background: C.noite, borderBottom: `1px solid ${C.line}`,
            padding: "calc(10px + env(safe-area-inset-top)) 16px 10px", display: "flex", alignItems: "center", gap: 12 } },
        React.createElement("div", { style: { flex: 1, minWidth: 0 } },
            React.createElement("div", { style: { fontFamily: SERIF, fontSize: 19, lineHeight: 1.2 } }, titulo),
            React.createElement("div", { style: { fontSize: 11.5, color: C.ink2, marginTop: 2, display: "flex", alignItems: "center", gap: 6 } },
                React.createElement("span", { style: { overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" } }, naoComecou
                    ? `${nomeDoCurso(curso)} começa na semana de ${fmt(cfg.semanaBaseSeg)}` : `Semana ${cfg.semanaAtual} · ${rotuloSemana(segAtual)}`),
                React.createElement("span", { title: t, "aria-label": t, style: { width: 6, height: 6, borderRadius: 3, background: cor, display: "inline-block", flexShrink: 0 } }))),
        React.createElement("div", { style: { textAlign: "right", flexShrink: 0 }, "aria-label": `${feitos} de ${total} pontos da semana` },
            React.createElement("div", { style: { fontFamily: SERIF, fontSize: 17 } },
                feitos,
                React.createElement("span", { style: { color: C.ink2, fontSize: 13 } },
                    "/",
                    total,
                    " pts")),
            React.createElement("div", { style: { width: 72, height: 4, background: C.line, borderRadius: 2, marginTop: 4, marginLeft: "auto" } },
                React.createElement("div", { style: { width: `${total ? Math.min(100, (100 * feitos) / total) : 0}%`, height: "100%", borderRadius: 2, background: corDoProgresso(total ? feitos / total : 0) } })))));
}
function Anel({ pct, tamanho = 84, traco = 7, rotulo }) {
    const r = (tamanho - traco) / 2, circ = 2 * Math.PI * r;
    return (React.createElement("svg", { width: tamanho, height: tamanho, style: { display: "block", margin: "0 auto" } },
        React.createElement("circle", { cx: tamanho / 2, cy: tamanho / 2, r: r, fill: "none", stroke: C.line, strokeWidth: traco }),
        React.createElement("circle", { cx: tamanho / 2, cy: tamanho / 2, r: r, fill: "none", stroke: corDoProgresso(pct), strokeWidth: traco, strokeDasharray: `${circ * pct} ${circ}`, strokeLinecap: "round", transform: `rotate(-90 ${tamanho / 2} ${tamanho / 2})` }),
        React.createElement("text", { x: "50%", y: "47%", textAnchor: "middle", dy: "0.1em", fill: C.ink, fontSize: "21", fontFamily: SERIF }, rotulo),
        React.createElement("text", { x: "50%", y: "68%", textAnchor: "middle", fill: C.ink2, fontSize: "10.5", fontFamily: SANS, letterSpacing: "0.08em" }, "PONTOS")));
}
function temasDaSemana(blocos, n) {
    return blocos.filter((b) => Number(b.semana) === n).map((b) => b.tema);
}
function proximaSemanaNum(blocos, n) {
    const ns = [...new Set(blocos.map((b) => Number(b.semana)))].sort((a, b) => a - b);
    return ns.find((x) => x > n) || null;
}
const ROTULO_SYNC = {
    local: ["neste aparelho", C.ink2], conectando: ["conectando…", C.ink2], deslogado: ["neste aparelho · sem login", C.ink2],
    sincronizando: ["sincronizando…", C.ink2], sincronizado: ["sincronizado", C.ok],
    enviando: ["enviando alterações…", C.amber], offline: ["offline · salvo no aparelho", C.amber],
    indisponivel: ["neste aparelho · Firebase indisponível", C.amber], erro: ["erro de sincronização", C.red],
};
function Cabecalho({ plano, cfg, blocos, hoje, registro, segAtual, sync, curso }) {
    const s = registro[segAtual] || { planejados: [], feitos: [] };
    const total = s.planejados.reduce((a, p) => a + (p.peso || 0), 0);
    const feitos = s.planejados.filter((p) => s.feitos.includes(p.id)).reduce((a, p) => a + (p.peso || 0), 0);
    const pct = total ? feitos / total : 0;
    const naoComecou = !!cfg.semanaBaseSeg && cfg.semanaBaseSeg > segAtual;
    const prox = naoComecou ? null : proximaSemanaNum(blocos, cfg.semanaAtual);
    const linha = (t) => t.join(" · ");
    // 2.9.3: compacto (anel ao lado da semana e dos temas), para o cartão Hoje aparecer logo na primeira tela
    const [tSync, corSync] = (sync && ROTULO_SYNC[sync.status]) || ROTULO_SYNC.local;
    return (React.createElement("header", { style: { background: C.noite, padding: "calc(12px + env(safe-area-inset-top)) 16px 12px" } },
        React.createElement("div", { style: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 } },
            React.createElement("h1", { style: { fontFamily: SERIF, fontSize: 19, fontWeight: 500, margin: 0, lineHeight: 1.2, letterSpacing: "-0.01em", color: C.ink } }, "Planejamento de Estudos"),
            sync && React.createElement("span", { style: { fontSize: 11.5, color: corSync, display: "flex", alignItems: "center", gap: 5, flexShrink: 0 } },
                React.createElement("span", { style: { width: 6, height: 6, borderRadius: 3, background: corSync, display: "inline-block" } }),
                tSync)),
        React.createElement("div", { style: { display: "flex", alignItems: "center", gap: 14, marginTop: 10 } },
            React.createElement("div", { style: { flexShrink: 0 } },
                React.createElement(Anel, { pct: pct, tamanho: 76, traco: 6, rotulo: `${feitos}/${total}` })),
            React.createElement("div", { style: { flex: 1, minWidth: 0 } },
                React.createElement("div", { style: { fontSize: 15, color: C.acento, fontWeight: 600, letterSpacing: "0.02em" } },
                    naoComecou ? `${nomeDoCurso(curso)} começa na semana de ${fmt(cfg.semanaBaseSeg)}` : `Semana ${cfg.semanaAtual}`,
                    React.createElement("span", { style: { fontSize: 12, color: C.ink2, fontWeight: 400, letterSpacing: 0 } },
                        " \u00B7 ",
                        rotuloSemana(segAtual))),
                React.createElement("div", { style: { fontSize: 13.5, lineHeight: 1.35, marginTop: 4 } },
                    naoComecou && React.createElement("span", { style: { color: C.ink2 } },
                        "Semana ",
                        cfg.semanaAtual,
                        ": "),
                    linha(temasDaSemana(blocos, cfg.semanaAtual))),
                prox && React.createElement("div", { style: { fontSize: 12, color: C.ink2, marginTop: 4, lineHeight: 1.35 } },
                    "Pr\u00F3xima (semana ",
                    prox,
                    "): ",
                    linha(temasDaSemana(blocos, prox))))),
        React.createElement("div", { style: { display: "flex", gap: 1, marginTop: 12, background: C.line, textAlign: "center" } },
            React.createElement(Caixa, { valor: diffDays(hoje, cfg.dataProva), rot: "dias at\u00E9 a prova" }),
            React.createElement(Caixa, { valor: plano.aulas.length, rot: "aulas restantes" }),
            React.createElement(Caixa, { valor: plano.atrasadas, rot: "revis\u00F5es vencidas" }))));
}
function Caixa({ valor, rot }) {
    return (React.createElement("div", { style: { flex: 1, background: C.noite, padding: "9px 2px 8px" } },
        React.createElement("div", { style: { fontFamily: SERIF, fontSize: 20, lineHeight: 1 } }, valor),
        React.createElement("div", { style: { fontSize: 11.5, color: C.ink2, marginTop: 4, lineHeight: 1.2 } }, rot)));
}
/* ---------- leitura do Anki com um toque (aba Semana) ---------- */
// pasta/AnkiConnect: lê na hora · arquivo: abre o seletor para escolher a exportação
function BarraAnki({ fonte, msg, ler, dono }) {
    const entrada = useRef(null);
    const [lendo, setLendo] = useState(false);
    const executar = async (opc) => { setLendo(true); try {
        await ler({ manual: true, ...opc });
    }
    finally {
        setLendo(false);
    } };
    return (React.createElement("div", { style: { display: "flex", alignItems: "center", gap: 10, background: C.surface, borderRadius: 10, padding: "8px 10px", margin: "2px 0 10px" } },
        React.createElement("span", { role: "status", "aria-live": "polite", style: { flex: 1, fontSize: 11.5, color: C.ink2, lineHeight: 1.4 } }, msg || (dono ? `Contagens lidas no ${dono}. “Ler do Anki” passa a ler por este aparelho.` : "Revisões de flashcards conferidas pelo Anki.")),
        React.createElement("button", { disabled: lendo, onClick: () => (fonte === "arquivo" ? entrada.current.click() : executar()), style: { ...BOTAO2, padding: "6px 11px", fontSize: 12.5, whiteSpace: "nowrap", borderColor: C.rev, color: C.rev } }, lendo ? "Lendo…" : fonte === "arquivo" ? "Importar do Anki" : "Ler do Anki"),
        React.createElement("input", { ref: entrada, type: "file", style: { display: "none" }, onChange: (e) => { const f = e.target.files[0]; e.target.value = ""; if (f)
                executar({ arquivo: f }); } })));
}
/* ---------- VIRADA DA SEMANA: o que ficou sem marcar e o que manter ---------- */
const GRUPOS_VIRADA = [["aula", "Aulas"], ["questoes", "Questões"], ["revisao", "Revisões · flashcards"], ["bonus", "Aulas bônus"]];
// moldura comum às duas etapas do painel
function Modal({ rotulo, topo, titulo, texto, children, rodape }) {
    useVoltar(true, () => { }); // pede uma escolha: o voltar não muda a aba por baixo
    return (React.createElement("div", { role: "dialog", "aria-modal": "true", "aria-label": rotulo, style: { position: "fixed", inset: 0, zIndex: 50, background: C.veu, display: "flex",
            alignItems: "flex-start", justifyContent: "center", overflowY: "auto", padding: "28px 12px" } },
        React.createElement("div", { style: { background: C.surface, width: "100%", maxWidth: 460, padding: "18px 16px 0", border: `1px solid ${C.line}`,
                borderRadius: 14, boxShadow: "0 12px 40px rgba(0,0,0,0.32)" } },
            React.createElement("div", { style: { fontSize: 11.5, color: C.ink2, letterSpacing: "0.02em" } }, topo),
            React.createElement("div", { style: { fontFamily: SERIF, fontSize: 21, margin: "6px 0 5px", lineHeight: 1.25 } }, titulo),
            React.createElement("div", { style: nota(0) }, texto),
            children,
            React.createElement("div", { style: { display: "flex", gap: 8, marginTop: 16, position: "sticky", bottom: -28,
                    background: C.surface, padding: "12px 0 14px", borderTop: `1px solid ${C.line}` } }, rodape))));
}
// lista de itens com caixa de seleção, agrupada por tipo
function ListaEscolha({ itens, sel, alterna, info }) {
    return GRUPOS_VIRADA.map(([t, nome]) => {
        const l = itens.filter((i) => i.tipo === t);
        return l.length > 0 && (React.createElement("div", { key: t, style: { marginTop: 12 } },
            React.createElement("div", { style: { display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 6 } },
                React.createElement("span", { style: { fontSize: 11.5, color: C.ink2 } },
                    nome,
                    " \u00B7 ",
                    l.length),
                React.createElement("button", { onClick: () => { const todas = l.every((i) => sel.has(i.id)); l.forEach((i) => alterna(i.id, !todas)); }, style: { border: "none", background: "none", color: C.acento, fontSize: 11.5, cursor: "pointer", padding: 0, fontFamily: SANS } }, l.every((i) => sel.has(i.id)) ? "desmarcar todas" : "marcar todas")),
            React.createElement("div", { style: { display: "grid", gap: 8 } }, l.map((i) => (React.createElement(Opcao, { key: i.id, marcada: sel.has(i.id), aoMudar: (v) => alterna(i.id, v), cor: C.acento },
                React.createElement("span", { style: { lineHeight: 1.35 } },
                    i.tema,
                    React.createElement("span", { style: { color: C.ink2, fontSize: 11.5 } },
                        i.tipo === "revisao" || i.tipo === "questoes" ? ` · ${i.rotulo}` : "",
                        " \u00B7 ",
                        i.peso,
                        " pts",
                        info ? info(i) : ""))))))));
    });
}
const useSelecao = (inicial) => {
    const [sel, setSel] = useState(() => new Set(inicial));
    const alterna = (id, v) => setSel((x) => { const n = new Set(x); v ? n.add(id) : n.delete(id); return n; });
    return [sel, alterna];
};
function PainelVirada({ k, itens, fechar, depois }) {
    const [sel, alterna] = useSelecao([]);
    const pts = itens.filter((i) => sel.has(i.id)).reduce((a, i) => a + (i.peso || 0), 0);
    return (React.createElement(Modal, { rotulo: "Fechamento da semana", topo: `Semana encerrada · ${rotuloSemana(k)}`, titulo: "Algo foi feito e ficou sem marcar?", texto: "O que voc\u00EA marcar conta para aquela semana e sai das metas redistribu\u00EDdas. O restante segue redistribu\u00EDdo.", rodape: React.createElement(React.Fragment, null,
            React.createElement("button", { style: { ...BOTAO, flex: 1 }, onClick: () => fechar(k, [...sel]) }, sel.size ? `Registrar ${sel.size} ${sel.size > 1 ? "itens" : "item"} · ${pts} pts` : "Nada a acrescentar"),
            React.createElement("button", { style: { ...BOTAO2, borderColor: C.line, color: C.ink2 }, onClick: depois }, "Agora n\u00E3o")) },
        React.createElement(ListaEscolha, { itens: itens, sel: sel, alterna: alterna })));
}
function PainelManter({ seg, sem, candidatos, salvar, depois }) {
    const { sobras, proximas, mantidos } = candidatos;
    const [sel, alterna] = useSelecao(mantidos.map((i) => i.id));
    const [verProximas, setVerProximas] = useState(!sobras.length && !mantidos.length);
    const todos = [...mantidos, ...sobras, ...proximas];
    const novos = todos.filter((i) => sel.has(i.id) && !i.fixado).reduce((a, i) => a + (i.peso || 0), 0);
    const quando = (i) => (i.fixado ? "" : ` · previsto para ${fmt(i.seg)}`) + (i.comAula && !i.fixado ? " · entra junto com a aula" : "");
    // função (não componente) para não recriar as caixas de seleção a cada toque
    const grupo = (titulo, itens, info) => itens.length > 0 && (React.createElement("div", { style: { marginTop: 16 } },
        React.createElement("div", { style: { fontSize: 12.5, color: C.ink, fontWeight: 600 } }, titulo),
        React.createElement(ListaEscolha, { itens: itens, sel: sel, alterna: alterna, info: info })));
    return (React.createElement(Modal, { rotulo: "Assuntos da semana", topo: `Semana de ${rotuloSemana(seg)}`, titulo: "Quer manter algum assunto nesta semana?", texto: "Os escolhidos ficam nesta semana, logo depois das aulas dela. O que n\u00E3o couber do restante vai para as pr\u00F3ximas.", rodape: React.createElement(React.Fragment, null,
            React.createElement("button", { style: { ...BOTAO, flex: 1 }, onClick: () => salvar([...sel]) }, sel.size ? `Manter ${sel.size} nesta semana${novos ? ` · +${novos} pts` : ""}` : "Seguir o plano"),
            React.createElement("button", { style: { ...BOTAO2, borderColor: C.line, color: C.ink2 }, onClick: depois }, "Agora n\u00E3o")) },
        sem && React.createElement("div", { style: { ...nota(10), color: C.ink2 } },
            "Esta semana: ",
            sem.pontos,
            " de ",
            sem.cap,
            " pontos planejados."),
        grupo("Já mantidos nesta semana", mantidos),
        grupo("Ficaram da semana passada", sobras, quando),
        !sobras.length && !mantidos.length && (React.createElement("div", { style: nota(14) }, "Nada da semana passada foi empurrado para depois.")),
        proximas.length > 0 && (React.createElement("div", { style: { marginTop: 16 } },
            React.createElement("button", { onClick: () => setVerProximas(!verProximas), "aria-expanded": verProximas, style: { border: "none", background: "none", padding: 0, cursor: "pointer", color: C.acento, fontSize: 12.5,
                    fontWeight: 600, fontFamily: SANS } },
                verProximas ? "▾" : "▸",
                " Adiantar das pr\u00F3ximas semanas \u00B7 ",
                proximas.length),
            verProximas && React.createElement(ListaEscolha, { itens: proximas, sel: sel, alterna: alterna, info: quando })))));
}
/* ---------- SEMANA: quatro checklists ---------- */
function TrocaBonus({ itens, aberto, setAberto, trocar, manter, perguntado }) {
    const [sel, setSel] = useState(() => new Set(itens.map((i) => i.id)));
    useEffect(() => { setSel(new Set(itens.map((i) => i.id))); }, [itens.map((i) => i.id).join()]);
    if (!itens.length)
        return null;
    const alterna = (id) => setSel((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });
    const BTN = { ...BOTAO2, flex: 1, padding: "9px 8px", fontSize: 12.5, border: `1px solid ${C.star}`, color: C.star };
    if (!aberto) {
        return perguntado ? null : (React.createElement("div", { style: { background: C.surface, borderLeft: `3px solid ${C.star}`, padding: "12px 13px", marginTop: 14 } },
            React.createElement("div", { style: { fontSize: 13.5, lineHeight: 1.45 } }, "Semana nova. Quer trocar as aulas b\u00F4nus sugeridas?"),
            React.createElement("div", { style: nota(6) }, "As trocadas voltam para o fim da fila e entram outras do mesmo n\u00EDvel de estrelas."),
            React.createElement("div", { style: { display: "flex", gap: 7, marginTop: 11 } },
                React.createElement("button", { style: { ...BTN, background: C.star, color: C.base, border: "none" }, onClick: () => setAberto(true) }, "Escolher"),
                React.createElement("button", { style: { ...BTN, borderColor: C.line, color: C.ink2 }, onClick: manter }, "Manter estas"))));
    }
    return (React.createElement("div", { style: { background: C.surface, borderLeft: `3px solid ${C.star}`, padding: "12px 13px", marginTop: 14 } },
        React.createElement("div", { style: { fontSize: 13, marginBottom: 4 } }, "Quais b\u00F4nus trocar?"),
        React.createElement("div", { style: { fontSize: 12, color: C.ink2, marginBottom: 9, lineHeight: 1.5 } }, "Marcadas ser\u00E3o substitu\u00EDdas; as demais continuam na semana."),
        itens.map((i) => (React.createElement("label", { key: i.id, style: { display: "flex", gap: 9, alignItems: "flex-start", padding: "5px 0", cursor: "pointer" } },
            React.createElement("input", { type: "checkbox", checked: sel.has(i.id), onChange: () => alterna(i.id), style: { accentColor: C.star, width: 17, height: 17, marginTop: 2 } }),
            React.createElement("span", { style: { fontSize: 13.5, lineHeight: 1.35 } },
                i.tema,
                React.createElement("span", { style: { color: C.star } },
                    " ",
                    "★".repeat(i.estrelas || 0)),
                React.createElement("span", { style: { color: C.ink2, fontSize: 11.5 } },
                    " \u00B7 semana ",
                    i.semana))))),
        React.createElement("div", { style: { display: "flex", gap: 7, marginTop: 10 } },
            React.createElement("button", { style: { ...BTN, background: C.star, color: C.base, border: "none" }, onClick: () => { trocar([...sel]); setAberto(false); } },
                "Trocar ",
                sel.size === itens.length ? "todas" : `(${sel.size})`),
            React.createElement("button", { style: { ...BTN, borderColor: C.line, color: C.ink2 }, onClick: () => { manter(); setAberto(false); } }, "Cancelar"))));
}
const DIA_SEM = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
const nomeDia = (d) => DIA_SEM[parse(d).getDay()];
const fmtMin = (m0) => { const m = Math.round(m0 || 0); return m >= 60 ? `${Math.floor(m / 60)} h${m % 60 ? ` ${String(m % 60).padStart(2, "0")}` : ""}` : `${m} min`; };
// cartão do dia: o que cabe hoje, a partir dos minutos do dia (escala e perfil do bloco do internato)
function CartaoHoje({ dia, concluir, partes = null, cfg, anki, irParaEscala, flash = null }) {
    const planejado = dia.itens.reduce((a, i) => a + i.minutos, 0);
    const excede = dia.itens.some((i) => i.excede);
    return (React.createElement("div", { style: { background: C.surface, borderRadius: 12, padding: "12px 12px 6px", marginTop: 14, border: `1px solid ${C.line}` } },
        React.createElement("div", { style: { display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 8 } },
            React.createElement("span", { style: { fontFamily: SERIF, fontSize: 16 } },
                "Hoje \u00B7 ",
                nomeDia(dia.data),
                ", ",
                fmtCurto(dia.data)),
            React.createElement("button", { onClick: irParaEscala, style: { border: "none", background: "none", cursor: "pointer",
                    color: C.acento, fontSize: 12.5, fontFamily: SANS, ...LINK_TOQUE } }, "escala")),
        React.createElement("div", { style: { fontSize: 12, color: C.ink2, marginTop: 4, lineHeight: 1.45 } },
            TIPO_DIA[dia.tipo] || "Dia comum",
            dia.bloco ? ` · ${dia.bloco.nome}` : "",
            dia.roteiro ? ` · tempo pelo roteiro: ${dia.roteiro}` : "",
            dia.provisorio && React.createElement("span", { style: { color: C.amber } }, " \u00B7 estimativa at\u00E9 a escala do m\u00EAs"),
            React.createElement("br", null),
            fmtMin(dia.cap),
            " para o plano",
            dia.flash > 0 ? ` (de ${fmtMin(dia.total)}; ${fmtMin(dia.flash)} ficam para os flashcards)` : "",
            dia.feitoHoje > 0 ? ` · ${fmtMin(dia.feitoHoje)} já feitos` : "",
            planejado > 0 ? ` · ${fmtMin(planejado)} planejados` : ""),
        flash && React.createElement(LinhaFlashHoje, { dia: dia, estudar: flash.estudar }),
        excede && React.createElement("div", { style: { fontSize: 12, color: C.amber, marginTop: 6, lineHeight: 1.45 } }, "O que falta da meta passa do tempo dos dias que restam; o que excede est\u00E1 marcado como \u201Cal\u00E9m do tempo do dia\u201D."),
        React.createElement("div", { style: { marginTop: 10 } },
            dia.cap === 0 && !dia.itens.length && React.createElement("div", { style: nota(0) }, "Dia sem tempo de estudo."),
            dia.cap > 0 && !dia.itens.length && React.createElement("div", { style: { ...nota(0), marginBottom: 8 } }, "Nada mais para hoje. O que falta da meta est\u00E1 nos pr\u00F3ximos dias."),
            dia.itens.map((it) => React.createElement(Item, { key: it.id, item: it, concluir: concluir, partes: partes, cfg: cfg, anki: anki })))));
}
// rodízio do internato: o bloco em andamento e, a até 14 dias, o próximo (os roteiros vêm do arquivo do repositório)
function CartaoRodizio({ cfg, setCfg, hoje, roteiros = ROTEIROS_EMBUTIDOS }) {
    const l = useMemo(() => rodiziosAtuais(cfg, hoje, roteiros), [cfg, hoje, roteiros]);
    return l.map((r, k) => React.createElement(BlocoRodizio, { key: r.bloco.ini + r.roteiro.id, ...r, compacto: k > 0, cfg: cfg, setCfg: setCfg, hoje: hoje }));
}
function BlocoRodizio({ bloco, roteiro, faltam, compacto, cfg, setCfg, hoje }) {
    const [aberto, setAberto] = useState(false);
    const dia = faltam ? bloco.ini : hoje, dow = parse(dia).getDay(), fdsDia = dow === 0 || dow === 6;
    const feito = (id) => !!cfg[chaveEntrega(bloco, id)];
    const marcar = (id, v) => setCfg((c) => { const x = { ...c }, k = chaveEntrega(bloco, id); if (v)
        x[k] = hoje;
    else
        delete x[k]; return x; });
    const entregas = (roteiro.entregas || []).map((e) => {
        const prazo = addDays(bloco.ini, e.dia), restam = diffDays(hoje, prazo), n = e.itens.filter(([id]) => feito(id)).length;
        return { ...e, prazo, restam, n, tudo: n === e.itens.length };
    });
    const aulas = roteiro.aulas, nAulas = aulas ? aulas.itens.filter(([id]) => feito(id)).length : 0;
    const tit = { fontSize: 12, fontWeight: 600, color: C.ink2, marginTop: 11, marginBottom: 2 };
    const linhas = (d) => (React.createElement("div", null,
        d.fixos.map(([h, o, onde], i) => (React.createElement("div", { key: i, style: { display: "flex", gap: 10, fontSize: 13.5, lineHeight: 1.45, padding: "2px 0" } },
            React.createElement("span", { style: { width: 44, flexShrink: 0, color: C.acento, fontVariantNumeric: "tabular-nums" } }, h),
            React.createElement("span", null,
                o,
                onde && React.createElement("span", { style: { color: C.ink2, fontSize: 12 } },
                    " \u00B7 ",
                    onde))))),
        d.aula && React.createElement("div", { style: nota(3) },
            "Aula sugerida: ",
            d.aula)));
    // o dia: horários da semana; fim de semana sem horários, o texto do fim de semana; senão, o aviso de sem horários
    const doDia = roteiro.semana && roteiro.semana[dow];
    const semHorario = roteiro.semHorario || "Horários não informados pela disciplina.";
    const textoDia = doDia ? null : fdsDia && roteiro.fds ? roteiro.fds : semHorario;
    const diasSemana = roteiro.semana ? [1, 2, 3, 4, 5, 6, 0].filter((k) => roteiro.semana[k]) : [];
    const temDetalhes = entregas.length || aulas || diasSemana.length || roteiro.fds || roteiro.frequencia || roteiro.avaliacao || roteiro.estudo
        || (roteiro.secoes || []).length || (roteiro.avisos || []).length || (roteiro.confirmar || []).length;
    return (React.createElement("section", { "aria-label": `Rodízio do internato: ${bloco.nome}`, style: { background: C.surface, borderRadius: 12, padding: "12px", marginTop: 14, border: `1px solid ${C.line}` } },
        React.createElement("div", { style: { fontFamily: SERIF, fontSize: compacto ? 15 : 16 } },
            compacto ? "Próximo rodízio" : "Rodízio",
            " \u00B7 ",
            bloco.nome),
        React.createElement("div", { style: nota(4) },
            fmtCurto(bloco.ini),
            " a ",
            fmtCurto(bloco.fim),
            faltam ? ` · começa ${faltam === 1 ? "amanhã" : `em ${faltam} dias`}` : ` · dia ${diffDays(bloco.ini, hoje) + 1} de ${diffDays(bloco.ini, bloco.fim) + 1}`),
        !compacto && React.createElement("div", { style: { marginTop: 9 } },
            faltam > 0 && React.createElement("div", { style: { ...nota(0), marginBottom: 3 } },
                "Primeiro dia (",
                nomeDia(dia),
                "):"),
            doDia ? React.createElement(React.Fragment, null,
                linhas(doDia),
                roteiro.depois && React.createElement("div", { style: nota(3) }, roteiro.depois),
                roteiro.semHorario && React.createElement("div", { style: nota(3) }, roteiro.semHorario)) : React.createElement("div", { style: nota(0) }, textoDia)),
        !compacto && (entregas.length > 0 || aulas) && React.createElement("div", { style: { borderTop: `1px solid ${C.line}`, marginTop: 10, paddingTop: 9 } },
            entregas.map((e) => React.createElement("div", { key: e.titulo, style: { fontSize: 13 } },
                e.titulo,
                " \u00B7 ",
                e.n,
                " de ",
                e.itens.length,
                React.createElement("span", { style: { color: e.tudo ? C.ok : e.restam < 0 ? C.red : e.restam <= 2 ? C.amber : C.ink2, fontSize: 12 } },
                    " · ",
                    e.tudo ? "concluído" : e.restam < 0 ? `prazo era ${fmtCurto(e.prazo)}` : `até ${nomeDia(e.prazo)}, ${fmtCurto(e.prazo)}${e.restam === 0 ? " (hoje)" : ""}`))),
            aulas && React.createElement("div", { style: { fontSize: 13, marginTop: entregas.length ? 3 : 0 } },
                aulas.titulo || "Aulas do módulo",
                " \u00B7 ",
                nAulas,
                " de ",
                aulas.itens.length,
                " assistidas")),
        temDetalhes && React.createElement("button", { onClick: () => setAberto(!aberto), "aria-expanded": aberto, style: { border: "none", background: "none", padding: "9px 0 0", cursor: "pointer",
                color: C.acento, fontSize: 12.5, fontFamily: SANS } },
            aberto ? "▾" : "▸",
            " ",
            compacto ? "Ver o roteiro" : "Detalhes do rodízio"),
        aberto && React.createElement("div", { style: { marginTop: 4 } },
            entregas.map((e) => React.createElement("div", { key: e.titulo },
                React.createElement("div", { style: tit },
                    e.titulo,
                    " \u00B7 at\u00E9 ",
                    nomeDia(e.prazo),
                    ", ",
                    fmtCurto(e.prazo)),
                e.itens.map(([id, nome]) => React.createElement("div", { key: id, style: { padding: "4px 0" } },
                    React.createElement(Opcao, { marcada: feito(id), aoMudar: (v) => marcar(id, v) }, nome))),
                e.ajuda && React.createElement("div", { style: nota(4) }, e.ajuda))),
            aulas && React.createElement("div", null,
                React.createElement("div", { style: tit },
                    aulas.titulo || "Aulas do módulo",
                    " (",
                    aulas.itens.length,
                    ")"),
                aulas.itens.map(([id, nome]) => React.createElement("div", { key: id, style: { padding: "3px 0" } },
                    React.createElement(Opcao, { marcada: feito(id), aoMudar: (v) => marcar(id, v) }, nome)))),
            diasSemana.map((k) => React.createElement("div", { key: k },
                React.createElement("div", { style: tit }, DIA_SEM[k]),
                linhas(roteiro.semana[k]))),
            diasSemana.length > 0 && diasSemana.length < 5 && React.createElement("div", { style: nota(4) },
                "Nos outros dias: ",
                semHorario.charAt(0).toLowerCase() + semHorario.slice(1)),
            roteiro.fds && React.createElement("div", null,
                React.createElement("div", { style: tit }, "s\u00E1b e dom"),
                React.createElement("div", { style: nota(2) }, roteiro.fds)),
            roteiro.estudo && React.createElement("div", null,
                React.createElement("div", { style: tit }, "Tempo de estudo no plano"),
                [1, 2, 3, 4, 5, 6, 0].filter((k) => roteiro.estudo.semana && roteiro.estudo.semana[k]).map((k) => {
                    const r = roteiro.estudo.semana[k];
                    return React.createElement("div", { key: k, style: nota(2) },
                        DIA_SEM[k],
                        ": ",
                        r.min !== undefined ? `${fmtMin(r.min)} por dia` : "",
                        r.min !== undefined && r.extra ? " e " : "",
                        r.extra ? `${r.extra > 0 ? "+" : "−"}${fmtMin(Math.abs(r.extra))}` : "",
                        r.motivo ? ` (${r.motivo})` : "");
                }),
                roteiro.estudo.dias && Object.keys(roteiro.estudo.dias).length > 0 && React.createElement("div", { style: nota(2) },
                    "Mais ",
                    Object.keys(roteiro.estudo.dias).length,
                    " dia(s) do bloco com tempo pr\u00F3prio."),
                roteiro.estudo.nota && React.createElement("div", { style: nota(3) }, roteiro.estudo.nota),
                React.createElement("div", { style: nota(3) }, "Com plant\u00E3o, folga ou \"sem estudo\" marcados na escala, vale a escala.")),
            roteiro.frequencia && React.createElement("div", null,
                React.createElement("div", { style: tit }, "Frequ\u00EAncia"),
                React.createElement("div", { style: nota(2) }, roteiro.frequencia)),
            roteiro.avaliacao && React.createElement("div", null,
                React.createElement("div", { style: tit }, "Avalia\u00E7\u00E3o"),
                roteiro.avaliacao.itens.map(([nome, peso]) => React.createElement("div", { key: nome, style: { display: "flex", justifyContent: "space-between", fontSize: 13, padding: "1px 0" } },
                    React.createElement("span", null, nome),
                    React.createElement("span", { style: { color: C.ink2, fontVariantNumeric: "tabular-nums" } }, peso))),
                roteiro.avaliacao.texto && React.createElement("div", { style: nota(3) }, roteiro.avaliacao.texto)),
            (roteiro.secoes || []).map((s) => React.createElement("div", { key: s.titulo },
                React.createElement("div", { style: tit }, s.titulo),
                s.itens.map((x) => React.createElement("div", { key: x, style: { ...nota(2), color: C.ink } },
                    s.itens.length > 1 ? "• " : "",
                    x)))),
            (roteiro.avisos || []).map((x) => React.createElement("div", { key: x, style: nota(9) }, x)),
            (roteiro.confirmar || []).length > 0 && React.createElement("div", null,
                React.createElement("div", { style: tit }, "A confirmar com a disciplina"),
                roteiro.confirmar.map((x) => React.createElement("div", { key: x, style: nota(2) },
                    "\u2022 ",
                    x))))));
}
// registro de acertos de um bloco de questões
const BANCAS = ["", "Unifesp", "USP-SP", "Outra", "Mista"];
function FormQuestoes({ inicial, salvar, cancelar }) {
    const [feitas, setFeitas] = useState(String(inicial.feitas ?? ""));
    const [acertos, setAcertos] = useState(String(inicial.acertos ?? ""));
    const [banca, setBanca] = useState(inicial.banca || "");
    const nF = Number(feitas), nA = Number(acertos);
    const valido = feitas !== "" && acertos !== "" && Number.isInteger(nF) && Number.isInteger(nA) && nF > 0 && nA >= 0 && nA <= nF;
    const campo = { ...CAMPO, padding: "7px 8px", fontSize: 14 };
    return (React.createElement("div", { style: { display: "grid", gridTemplateColumns: "1fr 1fr 1.3fr", gap: 6, margin: "8px 0 10px" } },
        React.createElement("label", { style: { fontSize: 12, color: C.ink2 } },
            "Feitas",
            React.createElement("input", { "aria-label": "Quest\u00F5es feitas", inputMode: "numeric", style: campo, value: feitas, onChange: (e) => setFeitas(e.target.value.replace(/\D/g, "")) })),
        React.createElement("label", { style: { fontSize: 12, color: C.ink2 } },
            "Acertos",
            React.createElement("input", { "aria-label": "Acertos", inputMode: "numeric", style: campo, value: acertos, onChange: (e) => setAcertos(e.target.value.replace(/\D/g, "")) })),
        React.createElement("label", { style: { fontSize: 12, color: C.ink2 } },
            "Banca",
            React.createElement("select", { "aria-label": "Banca", style: campo, value: banca, onChange: (e) => setBanca(e.target.value) }, BANCAS.map((b) => React.createElement("option", { key: b, value: b }, b || "não informar")))),
        React.createElement("div", { style: { gridColumn: "1 / -1", display: "flex", gap: 7, alignItems: "center" } },
            React.createElement("button", { disabled: !valido, style: { ...BOTAO, padding: "7px 12px", fontSize: 12.5, opacity: valido ? 1 : 0.5 }, onClick: () => salvar({ feitas: nF, acertos: nA, banca }) }, "Salvar"),
            React.createElement("button", { style: { ...BOTAO2, padding: "7px 12px", fontSize: 12.5 }, onClick: cancelar }, "Cancelar"),
            feitas !== "" && acertos !== "" && !valido && React.createElement("span", { style: { fontSize: 11.5, color: C.red } }, "Acertos n\u00E3o podem passar das feitas."))));
}
const pctAcerto = (r) => (r && r.feitas ? Math.round((100 * r.acertos) / r.feitas) : 0);
function Semana({ plano, cfg, registro, segAtual, concluir, desfazer, partes = null, anki, trocarBonus, manterBonus, bonusAdiado, abrirManter, leitorAnki, dias = [], hoje, questoes = {}, registrarQuestoes, irParaEscala, flash = null, setCfg, roteiros }) {
    const [trocaAberta, setTrocaAberta] = useState(false);
    const [infoMeta, setInfoMeta] = useState(false);
    const s = registro[segAtual] || { planejados: [], feitos: [] };
    const feitos = new Set(s.feitos);
    const todosItens = (plano.semanas[0]?.itens || []).filter((i) => !feitos.has(i.id));
    // o que está no cartão de hoje sai das listas abaixo; o resto mostra o dia sugerido
    const deHoje = dias.length && dias[0].data === hoje ? dias[0] : null;
    const idsHoje = new Set(deHoje ? deHoje.itens.map((i) => i.id) : []);
    // dia sugerido (o primeiro e o último, se o item foi dividido em partes)
    const sugerido = new Map();
    dias.forEach((d) => d.itens.forEach((i) => { const s = sugerido.get(i.id); sugerido.set(i.id, s ? [s[0], d.data] : [d.data, d.data]); }));
    const feitoParcial = (id) => Object.values((s.parcial || {})[id] || {}).reduce((a, m) => a + (Number(m) || 0), 0);
    const itens = todosItens.filter((i) => !idsHoje.has(i.id)).map((i) => {
        const d = sugerido.get(i.id), fp = feitoParcial(i.id);
        return { ...i, sugerido: d ? d[0] : undefined, sugeridoAte: d && d[1] !== d[0] ? d[1] : undefined,
            ...(fp > 0 ? { feitoParcial: fp, minutos: Math.max(0, minutosItem(i, cfg) - fp) } : {}) };
    });
    const g = (f) => itens.filter(f);
    const grupos = [
        ["Metas redistribuídas", g((i) => i.adiado > 0), C.amber],
        ["Aulas da semana", g((i) => !i.adiado && i.tipo === "aula"), areaColor("CLÍNICA")],
        ["Questões das aulas", g((i) => !i.adiado && i.tipo === "questoes"), C.card],
        ["Revisões · flashcards", g((i) => !i.adiado && i.tipo === "revisao"), C.rev],
        ["Aulas bônus", g((i) => !i.adiado && i.tipo === "bonus" && !i.baixa), C.star],
        ["Bônus de baixa prioridade", g((i) => !i.adiado && i.tipo === "bonus" && i.baixa), C.ink3],
    ];
    const sem = plano.semanas[0];
    const feitoPts = s.planejados.filter((p) => feitos.has(p.id)).reduce((a, p) => a + (p.peso || 0), 0);
    const metaPts = s.planejados.reduce((a, p) => a + (p.peso || 0), 0);
    return (React.createElement("div", null,
        deHoje && React.createElement(CartaoHoje, { dia: deHoje, concluir: concluir, partes: partes, cfg: cfg, anki: anki, irParaEscala: irParaEscala, flash: flash }),
        setCfg && React.createElement(CartaoRodizio, { cfg: cfg, setCfg: setCfg, hoje: hoje, roteiros: roteiros }),
        React.createElement(TrocaBonus, { itens: todosItens.filter((i) => i.tipo === "bonus"), aberto: trocaAberta, setAberto: setTrocaAberta, trocar: trocarBonus, manter: manterBonus, perguntado: !!s.bonusPerguntado }),
        sem && sem.pontos > sem.cap && (React.createElement("div", { style: { marginTop: 14 } },
            React.createElement(Aviso, null, (sem.feito || 0) >= sem.cap && !sem.itens.length
                ? React.createElement(React.Fragment, null,
                    "O que voc\u00EA j\u00E1 fez nesta semana (",
                    sem.feito,
                    " pontos) chegou ao que cabe nela (",
                    sem.cap,
                    "). O que faltava foi para as pr\u00F3ximas semanas.")
                : sem.itens.some((i) => i.fixado)
                    ? React.createElement(React.Fragment, null,
                        "As aulas da semana e os assuntos que voc\u00EA manteve somam ",
                        sem.pontos,
                        " pontos, acima da capacidade de ",
                        sem.cap,
                        ". Eles ficam na semana; o resto foi adiado.")
                    : sem.capSemana !== undefined
                        ? React.createElement(React.Fragment, null,
                            "As aulas desta semana",
                            sem.feito ? ", com o que você já fez," : "",
                            " somam ",
                            sem.pontos,
                            " pontos, acima dos ",
                            sem.cap,
                            " que cabem nos dias que restam. Elas t\u00EAm prioridade e ficam na semana; o resto foi para as pr\u00F3ximas.")
                        : React.createElement(React.Fragment, null,
                            "As aulas desta semana ocupam ",
                            sem.pontos,
                            " pontos, acima da capacidade de ",
                            sem.cap,
                            ". Elas t\u00EAm prioridade e ficam na semana; o resto foi adiado. Se isso se repetir, aumente a capacidade em Dados.")))),
        React.createElement(SecaoTitulo, { texto: `Meta da semana · ${feitoPts} de ${metaPts} pontos${sem && sem.fator < 1 ? ` · carga reduzida ${Math.round((1 - sem.fator) * 100)}%` : ""}` }),
        (() => {
            // a meta da semana em andamento acompanha o tempo dos dias que restam (2.9.2); os números ficam à vista e a
            // explicação, atrás do "i" (3.0.1)
            const resto = sem && sem.capSemana !== undefined, mudou = s.meta0 !== undefined && s.meta0 !== metaPts;
            const tempo = sem && sem.minutos > 0 && (!sem.fixa || sem.flashDesc || resto);
            const linha = [mudou && `Meta ajustada de ${s.meta0} para ${metaPts} pontos`,
                tempo && (resto ? `${fmtMin(sem.restaMin)} para o plano nos dias que restam` : `${fmtMin(sem.minutos)} para o plano nesta semana`)].filter(Boolean);
            const explica = [resto && `Na semana em andamento, a meta usa só o tempo dos dias que restam${mudou ? "" : ` (a semana inteira teria tempo para ${sem.capSemana} pontos)`}; o que não cabe vai para as próximas semanas.`,
                mudou && !resto && `No início da semana a meta era de ${s.meta0} pontos.`,
                tempo && sem.flashDesc && `Do tempo de estudo, já estão descontados ~${fmtMin(sem.flash)} por dia para os flashcards fora das revisões (média prevista, revista a cada semana).`,
                sem && sem.provisoria && "Parte do tempo é estimada até a escala do mês sair."].filter(Boolean);
            if (!linha.length)
                return null;
            return React.createElement("div", { style: { ...nota(-4), marginBottom: 8 } },
                React.createElement("div", { style: { display: "flex", alignItems: "center", gap: 6 } },
                    React.createElement("span", { style: { flex: 1 } },
                        linha.join(" · "),
                        sem && sem.provisoria ? " (estimado)" : ""),
                    explica.length > 0 && React.createElement(BotaoInfo, { aberto: infoMeta, alternar: () => setInfoMeta(!infoMeta), rotulo: "Como a meta \u00E9 calculada" })),
                infoMeta && explica.length > 0 && React.createElement("div", { style: { marginTop: 6, paddingLeft: 10, borderLeft: `2px solid ${C.line}` } }, explica.join(" ")));
        })(),
        deHoje && itens.length > 0 && React.createElement("div", { style: { ...nota(-2), marginBottom: 4 } }, "Restante da meta, com o dia sugerido para cada item:"),
        abrirManter && React.createElement("button", { onClick: abrirManter, style: { border: "none", background: "none", padding: "11px 0", margin: "-14px 0 -5px",
                cursor: "pointer", color: C.acento, fontSize: 12.5, fontFamily: SANS, display: "block", textAlign: "left" } }, (() => {
            const n = (sem ? sem.itens : []).filter((i) => i.fixado).length;
            return n ? `${n} ${n > 1 ? "assuntos mantidos" : "assunto mantido"} nesta semana · alterar` : "Manter assuntos específicos nesta semana";
        })()),
        leitorAnki && React.createElement(BarraAnki, { ...leitorAnki }),
        todosItens.length === 0 && React.createElement(Vazio, { texto: "Semana zerada. Os objetivos da pr\u00F3xima aparecem no s\u00E1bado." }),
        grupos.map(([t, l, cor]) => l.length > 0 && (React.createElement("div", { key: t, style: { marginBottom: 14 } },
            React.createElement("div", { style: { display: "flex", justifyContent: "space-between", alignItems: "baseline", margin: "10px 0 7px" } },
                React.createElement("span", { style: { fontSize: 11.5, color: cor, textTransform: "uppercase", letterSpacing: "0.04em" } }, t),
                React.createElement("span", { style: { fontSize: 12, color: C.ink2 } },
                    t === "Aulas bônus" && !trocaAberta && s.bonusPerguntado && (React.createElement("button", { onClick: () => setTrocaAberta(true), style: { border: "none", background: "none", color: C.star,
                            fontSize: 12, marginRight: 10, cursor: "pointer", padding: 0, textDecoration: "underline" } }, "trocar")),
                    t === "Revisões · flashcards" && ehAndroid() && (React.createElement("a", { href: ABRIR_ANKIDROID, style: { color: C.rev, marginRight: 10, textDecoration: "none" } }, "Abrir AnkiDroid")),
                    l.length,
                    " \u00B7 ",
                    l.reduce((a, i) => a + i.peso, 0),
                    " pts")),
            l.map((it) => React.createElement(Item, { key: it.id, item: it, concluir: concluir, partes: partes, cfg: cfg, anki: anki }))))),
        s.feitos.length > 0 && (React.createElement(React.Fragment, null,
            React.createElement(SecaoTitulo, { texto: `Concluídos nesta semana · ${s.feitos.length}` }),
            React.createElement("div", { style: { background: C.surface, padding: "8px 12px" } }, s.planejados.filter((p) => feitos.has(p.id)).map((p) => (React.createElement(Concluido, { key: p.id, p: p, desfazer: desfazer, peloAnki: !!(s.auto || {})[p.id], idQ: "q_" + segAtual + "_" + p.id, questoes: questoes, registrarQuestoes: registrarQuestoes })))))),
        React.createElement("div", { style: { marginTop: 22 } },
            React.createElement(Grafico, { registro: registro, segAtual: segAtual, plano: plano }))));
}
function Concluido({ p, desfazer, peloAnki, idQ, questoes = {}, registrarQuestoes }) {
    const [aberto, setAberto] = useState(false);
    const [form, setForm] = useState(false);
    const opc = { flex: 1, padding: "7px 8px", fontSize: 12, cursor: "pointer", fontFamily: SANS,
        background: "transparent", border: `1px solid ${C.line}`, color: C.ink2, lineHeight: 1.3 };
    // acertos: nas questões pós-aula e nas revisões (que trazem questões de apoio)
    const comQuestoes = registrarQuestoes && (p.tipo === "questoes" || p.tipo === "revisao");
    const reg = comQuestoes ? questoes[idQ] : null;
    return (React.createElement("div", { style: { padding: "5px 0", borderBottom: aberto || form ? `1px solid ${C.line}` : "none" } },
        React.createElement("div", { style: { display: "flex", alignItems: "center", gap: 10 } },
            React.createElement("button", { onClick: () => setAberto(!aberto), "aria-label": "Op\u00E7\u00F5es", title: "Desfazer marca\u00E7\u00E3o", style: { width: 21, height: 21, flexShrink: 0, cursor: "pointer",
                    border: `1px solid ${aberto ? C.acento : C.line}`, background: "transparent", borderRadius: 4,
                    color: aberto ? C.acento : C.ink2, fontSize: 12, lineHeight: 1, padding: 0 } }, "\u2715"),
            React.createElement("span", { style: { fontSize: 13, color: C.ink2, lineHeight: 1.4, textDecoration: "line-through", flex: 1 } },
                p.tema,
                " ",
                React.createElement("span", { style: { color: C.ink2 } },
                    "\u00B7 ",
                    p.peso,
                    " pts")),
            peloAnki && React.createElement("span", { style: { fontSize: 11.5, color: C.card, whiteSpace: "nowrap" } }, "pelo Anki"),
            comQuestoes && !form && (React.createElement("button", { onClick: () => setForm(true), style: { border: "none", background: "none", padding: 0, cursor: "pointer",
                    fontSize: 11.5, fontFamily: SANS, whiteSpace: "nowrap", color: reg ? C.ok : C.card } }, reg ? `${reg.acertos}/${reg.feitas} · ${pctAcerto(reg)}%` : "acertos"))),
        form && React.createElement("div", { style: { marginLeft: 31 } },
            React.createElement(FormQuestoes, { inicial: reg || { feitas: "", acertos: "" }, salvar: (v) => {
                    registrarQuestoes(idQ, { ...v, blocoId: String(p.id).split(":")[0], tema: p.tema, etapa: p.rotulo,
                        em: (reg && reg.em) || hojeISO() });
                    setForm(false);
                }, cancelar: () => setForm(false) }),
            reg && React.createElement("button", { style: { border: "none", background: "none", padding: 0, margin: "-4px 0 8px", cursor: "pointer",
                    fontSize: 11.5, color: C.red, fontFamily: SANS }, onClick: () => { registrarQuestoes(idQ, null); setForm(false); } }, "apagar registro")),
        aberto && (React.createElement("div", { style: { display: "flex", gap: 7, margin: "8px 0 10px 31px" } },
            React.createElement("button", { style: opc, onClick: () => { desfazer(p, "pendencia"); setAberto(false); } },
                "Voltar \u00E0s pend\u00EAncias",
                React.createElement("br", null),
                React.createElement("span", { style: { color: C.ink3 } }, "fica nesta semana")),
            React.createElement("button", { style: opc, onClick: () => { desfazer(p, "remover"); setAberto(false); } },
                "Tirar da semana",
                React.createElement("br", null),
                React.createElement("span", { style: { color: C.ink3 } }, "reagenda para outra"))))));
}
function LinhaAnki({ item, cfg, anki }) {
    const decks = (cfg.ankiMapa || {})[item.blocoId] || [];
    const st = anki[item.blocoId];
    if (!decks.length && !(st && st.app))
        return null;
    if (!st)
        return React.createElement("div", { style: { fontSize: 11.5, color: C.ink2, marginTop: 4 } }, cfgCartoes(cfg).ativo ? "Flashcards: nenhum cartão nos baralhos desta aula" : "Anki: ainda sem leitura deste baralho");
    const zerado = st.pend === 0;
    return (React.createElement("div", { style: { fontSize: 11.5, marginTop: 4, color: zerado ? C.ok : C.card } },
        st.app ? "Flashcards" : "Anki",
        ": ",
        zerado ? "nenhum cartão pendente" : `${st.pend} cartões pendentes`,
        st.rev > 0 && React.createElement("span", { style: { color: C.ink2 } },
            " \u00B7 ",
            st.rev,
            " revisados na semana"),
        !st.app && React.createElement("span", { style: { color: C.ink2 } },
            " \u00B7 lido ",
            horaCurta(st.em))));
}
// botão de marcar com área de toque de 44 × 44 px (2.9.3); o desenho continua do tamanho de antes e a margem negativa
// mantém o lugar dele na linha
function BotaoMarcar({ onClick, rotulo, cor, tam = 24, raio = 6, topo = 0, fonte = 13.5 }) {
    const folga = (44 - tam) / 2;
    return (React.createElement("button", { onClick: onClick, "aria-label": rotulo, style: { width: 44, height: 44, margin: `${topo - folga}px ${-folga}px ${-folga}px`, padding: 0,
            border: "none", background: "transparent", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 } },
        React.createElement("span", { style: { width: tam, height: tam, boxSizing: "border-box", border: `1.5px solid ${cor}`, borderRadius: raio, color: cor, fontSize: fonte,
                lineHeight: 1, display: "flex", alignItems: "center", justifyContent: "center", fontFamily: SANS } }, "\u2713")));
}
// texto que funciona como botão (ex.: "concluir tudo"), com área de toque mais alta sem mudar o desenho
const LINK_TOQUE = { padding: "12px 8px", margin: "-12px -8px", position: "relative" };
function Item({ item, concluir, partes = null, cfg, anki }) {
    const cor = item.tipo === "bonus" ? (item.baixa ? C.ink3 : C.star)
        : item.tipo === "questoes" ? C.card : item.tipo === "revisao" ? C.rev : areaColor(item.area);
    const soParte = !!(partes && item.partes > 1 && item.parte < item.partes);
    const link = { border: "none", background: "none", padding: 0, cursor: "pointer", color: C.acento, fontSize: 11.5, fontFamily: SANS };
    return (React.createElement("div", { style: { background: C.surface, borderLeft: `3px solid ${item.adiado > 0 ? C.amber : cor}`, borderRadius: 10,
            marginBottom: 7, padding: "11px 12px", display: "flex", gap: 11, alignItems: "flex-start" } },
        React.createElement(BotaoMarcar, { onClick: () => (soParte ? partes.concluir(item) : concluir(item)), rotulo: soParte ? `Concluir parte ${item.parte} de ${item.partes}` : "Concluir", cor: cor, tam: 24, topo: 0 }),
        React.createElement("div", { style: { flex: 1, minWidth: 0 } },
            React.createElement("div", { style: { fontSize: 12, color: cor, fontWeight: 600, marginBottom: 2 } },
                "Semana ",
                item.semana,
                " \u00B7 ",
                item.rotulo,
                item.atraso > 0 && React.createElement("span", { style: { color: C.amber } },
                    " \u00B7 ",
                    item.atraso,
                    "d de atraso"),
                item.atrasada && React.createElement("span", { style: { color: C.amber } }, " \u00B7 aula atrasada"),
                item.fixado && React.createElement("span", { style: { color: C.ok } }, " \u00B7 mantido nesta semana")),
            React.createElement("div", { style: { fontSize: 14.5, lineHeight: 1.3 } }, item.tema),
            React.createElement("div", { style: { fontSize: 11.5, color: C.ink2, marginTop: 3 } },
                item.peso,
                " pts",
                cfg && ` · ${fmtMin(item.minutos ?? minutosItem(item, cfg))}${item.feitoParcial > 0 && !item.partes ? " restantes" : ""}`,
                item.partes > 1 && React.createElement("span", { style: { color: C.ink } },
                    " \u00B7 parte ",
                    item.parte,
                    " de ",
                    item.partes,
                    " (de ",
                    fmtMin(item.total),
                    item.feitoParcial > 0 ? " restantes" : "",
                    ")"),
                item.feitoParcial > 0 && React.createElement("span", null,
                    " \u00B7 ",
                    fmtMin(item.feitoParcial),
                    " j\u00E1 feitos",
                    partes && React.createElement(React.Fragment, null,
                        " (",
                        React.createElement("button", { style: link, onClick: () => partes.desfazer(item) }, "desfazer"),
                        ")")),
                item.sugerido && React.createElement("span", { style: { color: C.acento } },
                    " \u00B7 ",
                    nomeDia(item.sugerido),
                    item.sugeridoAte ? ` a ${nomeDia(item.sugeridoAte)} (em partes)` : ""),
                item.excede && React.createElement("span", { style: { color: C.amber } }, " \u00B7 al\u00E9m do tempo do dia"),
                item.questoes > 0 && item.tipo !== "revisao" && ` · ${item.questoes} questões`,
                item.tipo === "revisao" && item.questoes > 0 && ` · ${item.questoes} questões de apoio`,
                item.adiado > 0 && React.createElement("span", { style: { color: item.adiado >= 3 ? C.red : C.amber } },
                    " \u00B7 adiada ",
                    item.adiado,
                    "\u00D7")),
            soParte && React.createElement("div", { style: { marginTop: 4 } },
                React.createElement("button", { style: { ...link, ...LINK_TOQUE }, onClick: () => concluir(item) }, "concluir tudo")),
            item.tipo === "revisao" && cfg && anki && React.createElement(LinhaAnki, { item: item, cfg: cfg, anki: anki }))));
}
/* ---------- GRÁFICO ---------- */
function Grafico({ registro, segAtual, plano }) {
    const [info, setInfo] = useState(false);
    const pts = (arr) => arr.reduce((a, p) => a + (p.peso || 0), 0);
    const dados = [];
    Object.keys(registro).sort().forEach((k) => {
        const r = registro[k];
        dados.push({ k, total: pts(r.planejados), feitos: pts(r.planejados.filter((p) => r.feitos.includes(p.id))),
            atual: k === segAtual, previsto: false, fechada: !!r.fechada });
    });
    // semanas futuras já demarcadas até o fim do ano
    const fimAno = segAtual.slice(0, 4) + "-12-31";
    plano.semanas.slice(1).forEach((s) => {
        if (s.seg > fimAno)
            return;
        dados.push({ k: s.seg, total: s.pontos, feitos: 0, atual: false, previsto: true, fator: s.fator });
    });
    if (!dados.length)
        return null;
    const max = Math.max(...dados.map((d) => d.total), 1);
    const L = 15, H = 92, G = 5;
    const W = dados.length * (L + G);
    // o desenho encolhe para caber em ~380 px: a fonte cresce na mesma proporção (≥ 10 px na tela) e os rótulos ficam
    // a cada "passo" semanas para não se encavalarem (2.9.3; antes, 7 unidades viravam 3-4 px num ano inteiro)
    const fsRot = Math.max(7, (10 * (W + 14)) / 380), passoRot = Math.max(1, Math.ceil((fsRot * 1.25) / (L + G)));
    const altRot = 14 + fsRot * 2.6;
    const totFeitos = dados.filter((d) => !d.previsto).reduce((a, d) => a + d.feitos, 0);
    const totFalta = dados.filter((d) => d.fechada).reduce((a, d) => a + d.total - d.feitos, 0);
    const totPend = dados.filter((d) => !d.previsto && !d.fechada).reduce((a, d) => a + d.total - d.feitos, 0);
    const totPrev = dados.filter((d) => d.previsto).reduce((a, d) => a + d.total, 0);
    return (React.createElement("div", { style: { background: C.surface, padding: "13px 13px 11px", marginTop: 14 } },
        React.createElement("div", { style: { display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 11 } },
            React.createElement("span", { style: { fontSize: 13, fontWeight: 600 } }, "Pontos por semana"),
            React.createElement("span", { style: { fontSize: 11.5, color: C.ink2 } }, "in\u00EDcio de cada semana")),
        React.createElement("svg", { width: "100%", viewBox: `-14 0 ${W + 14} ${H + altRot}`, style: { display: "block" } }, dados.map((d, i) => {
            const x = i * (L + G), hT = (d.total / max) * H, hF = (d.feitos / max) * H;
            return (React.createElement("g", { key: d.k },
                d.fechada && hT > hF && React.createElement("rect", { x: x, y: H - hT, width: L, height: hT - hF, fill: C.falta }),
                hF > 0 && React.createElement("rect", { x: x, y: H - hF, width: L, height: hF, fill: C.cumprido }),
                React.createElement("rect", { x: x + 0.5, y: H - hT + 0.5, width: L - 1, height: Math.max(0, hT - 1), fill: "none", stroke: C.contorno, strokeWidth: "1", strokeDasharray: d.previsto && d.fator < 1 ? "2 2" : "0" }),
                d.atual && React.createElement("rect", { x: x, y: H + 3, width: L, height: 2, fill: C.acento }),
                (i % passoRot === 0 || d.atual) && React.createElement("text", { x: x + L / 2, y: H + 12, textAnchor: "end", fontSize: fsRot, fontFamily: SANS, fill: d.atual ? C.acento : C.ink2, fontWeight: d.atual ? 600 : 400, transform: `rotate(-60 ${x + L / 2} ${H + 12})` }, fmtCurto(d.k))));
        })),
        React.createElement("div", { style: { display: "flex", gap: 14, marginTop: 9, fontSize: 12, color: C.ink2, flexWrap: "wrap", alignItems: "center" } },
            React.createElement(Leg, { cor: C.cumprido, t: `${totFeitos} cumpridos` }),
            React.createElement(Leg, { cor: C.falta, t: `${totFalta} não cumpridos` }),
            React.createElement(Leg, { contorno: true, t: `${totPend} em aberto · ${totPrev} previstos` }),
            React.createElement("span", { style: { marginLeft: "auto" } },
                React.createElement(BotaoInfo, { aberto: info, alternar: () => setInfo(!info), rotulo: "Como ler o gr\u00E1fico" }))),
        info && React.createElement("div", { style: { fontSize: 12, color: C.ink2, marginTop: 7, lineHeight: 1.45 } }, "Verde \u00E9 o cumprido; vermelho, o que ficou por fazer em semanas j\u00E1 fechadas; a parte s\u00F3 com contorno ainda est\u00E1 por fazer. Contorno tracejado marca carga reduzida.")));
}
const Leg = ({ cor, t, contorno }) => (React.createElement("span", { style: { display: "flex", alignItems: "center", gap: 6 } },
    React.createElement("span", { style: { width: 10, height: 10, display: "inline-block",
            background: contorno ? "transparent" : cor, border: contorno ? `1px solid ${C.contorno}` : "none", borderRadius: 2 } }),
    t));
/* ---------- PLANO ---------- */
const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const COR_MARCA = { pd: C.amber, pn: C.red, fo: C.ok, se: C.ink3 };
const SIGLA_MARCA = { pd: "PD", pn: "PN", fo: "F", se: "×" };
// escala do mês: toque no dia para alternar entre plantão diurno, plantão noturno/24 h, folga, sem estudo e nada
function CalendarioEscala({ cfg, escala, hoje, marcarDia, confirmarMes, irParaDados }) {
    const [mes, setMes] = useState(hoje.slice(0, 7));
    const [a, m] = mes.split("-").map(Number);
    const primeiro = `${mes}-01`, nDias = new Date(a, m, 0).getDate(), vazio = parse(primeiro).getDay();
    const blocosInt = blocosInternato(cfg);
    const dias = Array.from({ length: nDias }, (_, i) => {
        const d = `${mes}-${String(i + 1).padStart(2, "0")}`;
        const info = infoDia(d, cfg, escala, blocosInt);
        return { ...info, cap: Math.round(info.min * fatorCarga(sabado(d), cfg)) };
    });
    const blocosMes = blocosInt.filter((b) => b.ini <= `${mes}-${String(nDias).padStart(2, "0")}` && b.fim >= primeiro);
    const perfis = perfisDe(cfg);
    const esperados = blocosMes.some((b) => (perfis[b.perfil] || {}).plantoesSemana > 0);
    const lancada = mesConfirmado(escala, primeiro);
    const mudar = (k) => { const d = new Date(a, m - 1 + k, 1); setMes(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`); };
    const total = dias.reduce((s, d) => s + d.cap, 0);
    const seta = { ...BOTAO2, padding: "4px 12px", fontSize: 17, lineHeight: 1, minWidth: 44, minHeight: 44 };
    return (React.createElement("div", { style: { ...CARTAO, padding: 12 } },
        React.createElement("div", { style: { display: "flex", alignItems: "center", justifyContent: "space-between" } },
            React.createElement("button", { "aria-label": "M\u00EAs anterior", style: seta, onClick: () => mudar(-1) }, "\u2039"),
            React.createElement("span", { style: { fontFamily: SERIF, fontSize: 16 } },
                MESES[m - 1],
                " de ",
                a),
            React.createElement("button", { "aria-label": "Pr\u00F3ximo m\u00EAs", style: seta, onClick: () => mudar(1) }, "\u203A")),
        React.createElement("div", { style: { ...nota(8), textAlign: "center" } },
            blocosMes.length ? blocosMes.map((b) => `${b.nome} (${perfis[b.perfil] ? perfis[b.perfil].nome : b.perfil})`).join(" · ")
                : cfg.internato ? "Nenhum bloco do internato neste mês" : "Internato ainda não configurado",
            " · ",
            fmtMin(total),
            " no m\u00EAs"),
        React.createElement("div", { role: "grid", "aria-label": "Escala do m\u00EAs", style: { display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gap: 3, marginTop: 10 } },
            DIA_SEM.map((d) => React.createElement("div", { key: d, style: { fontSize: 11.5, color: C.ink2, textAlign: "center", paddingBottom: 2 } }, d)),
            Array.from({ length: vazio }, (_, i) => React.createElement("div", { key: "v" + i })),
            dias.map((d) => {
                const k = SEQUENCIA_MARCAS.indexOf(d.marca || ""), prox = SEQUENCIA_MARCAS[(k + 1) % SEQUENCIA_MARCAS.length];
                const cor = COR_MARCA[d.marca] || (d.tipo === "pos" ? C.card : C.line);
                return (React.createElement("button", { key: d.data, onClick: () => marcarDia(d.data, prox), "aria-label": `${Number(d.data.slice(8))}: ${d.marca ? MARCAS[d.marca] : TIPO_DIA[d.tipo] || "dia comum"}, ${d.cap} minutos`, style: { background: d.data === hoje ? C.acentoSuave : C.noite, border: `1px solid ${cor}`, borderRadius: 6,
                        padding: "4px 0 3px", cursor: "pointer", color: C.ink, fontFamily: SANS, minHeight: 50 } },
                    React.createElement("div", { style: { fontSize: 12.5, fontWeight: d.data === hoje ? 700 : 500 } }, Number(d.data.slice(8))),
                    React.createElement("div", { style: { fontSize: 11, color: COR_MARCA[d.marca] || (d.tipo === "pos" ? C.card : C.ink3), fontWeight: 600, minHeight: 12 } }, d.marca ? SIGLA_MARCA[d.marca] : d.tipo === "pos" ? "pós" : ""),
                    React.createElement("div", { style: { fontSize: 11, color: d.provisorio ? C.amber : C.ink2 } }, d.cap)));
            })),
        React.createElement("div", { style: { ...nota(9), display: "flex", flexWrap: "wrap", gap: "4px 12px" } },
            React.createElement("span", null,
                React.createElement("b", { style: { color: C.amber } }, "PD"),
                " plant\u00E3o diurno"),
            React.createElement("span", null,
                React.createElement("b", { style: { color: C.red } }, "PN"),
                " noturno ou 24 h"),
            React.createElement("span", null,
                React.createElement("b", { style: { color: C.card } }, "p\u00F3s"),
                " p\u00F3s-plant\u00E3o"),
            React.createElement("span", null,
                React.createElement("b", { style: { color: C.ok } }, "F"),
                " folga"),
            React.createElement("span", null,
                React.createElement("b", { style: { color: C.ink3 } }, "\u00D7"),
                " sem estudo"),
            React.createElement("span", null, "n\u00FAmero: minutos de estudo")),
        React.createElement("div", { style: { marginTop: 10, borderTop: `1px solid ${C.line}`, paddingTop: 10 } },
            React.createElement(Opcao, { marcada: lancada, aoMudar: (v) => confirmarMes(mes, v) },
                "Escala de ",
                MESES[m - 1],
                " lan\u00E7ada"),
            React.createElement("div", { style: nota(6) }, lancada ? "Dias sem marca contam como dias comuns do bloco."
                : esperados ? `Até a escala sair, o app desconta os plantões esperados do bloco e planeja com ${Math.round(MARGEM_SEM_ESCALA * 100)}% (minutos em amarelo). Marcar um dia já dá o mês como lançado.`
                    : "Marque os plantões quando a escala sair. Marcar um dia já dá o mês como lançado."),
            !cfg.internato && React.createElement("button", { style: { ...BOTAO2, marginTop: 10, width: "100%" }, onClick: irParaDados }, "Configurar os blocos do internato"))));
}
function PlanoSemanal({ plano, segAtual, cfg, escala = {}, hoje, marcarDia, confirmarMes, irParaDados }) {
    return (React.createElement("div", null,
        marcarDia && React.createElement(React.Fragment, null,
            React.createElement(SecaoTitulo, { texto: "Escala do internato" }),
            React.createElement(CalendarioEscala, { cfg: cfg, escala: escala, hoje: hoje, marcarDia: marcarDia, confirmarMes: confirmarMes, irParaDados: irParaDados })),
        React.createElement(SecaoTitulo, { texto: "Pr\u00F3ximas 14 semanas" }),
        plano.semanas.slice(0, 14).map((s) => {
            const cont = (t) => s.itens.filter((i) => i.tipo === t);
            const atual = s.seg === segAtual;
            return (React.createElement("div", { key: s.seg, style: { background: C.surface, marginBottom: 7, padding: "11px 12px",
                    outline: atual ? `1.5px solid ${C.acento}` : "none" } },
                React.createElement("div", { style: { display: "flex", justifyContent: "space-between", fontSize: 12,
                        color: atual ? C.acento : C.ink2, marginBottom: 8, fontWeight: atual ? 600 : 400 } },
                    React.createElement("span", null,
                        rotuloSemana(s.seg),
                        atual ? " · atual" : ""),
                    React.createElement("span", null,
                        s.pontos,
                        "/",
                        s.cap,
                        " pts",
                        cfg.internato && s.minutos ? ` · ${fmtMin(s.minutos)}` : "",
                        s.provisoria ? " · estimada" : "",
                        s.fator < 1 ? " · reduzida" : "")),
                cont("aula").map((i) => (React.createElement("div", { key: i.id, style: { fontSize: 13.5, lineHeight: 1.5, display: "flex", gap: 7 } },
                    React.createElement("span", { style: { width: 3, background: areaColor(i.area), flexShrink: 0 } }),
                    React.createElement("span", null, i.tema)))),
                React.createElement("div", { style: nota(6) },
                    cont("questoes").length,
                    " quest\u00F5es \u00B7 ",
                    cont("revisao").length,
                    " revis\u00F5es \u00B7 ",
                    cont("bonus").length,
                    " b\u00F4nus")));
        })));
}
/* ---------- BÔNUS ---------- */
const BONUS_VISIVEIS = 8; // da fila prioritária, as primeiras à vista (3.0.1); o resto num toque
function Bonus({ bonus, cfg, setCfg, toggle }) {
    const [verTudo, setVerTudo] = useState(false);
    const [verFila, setVerFila] = useState(false);
    const [info, setInfo] = useState(false);
    const peso = (x) => pesoBonus(x, cfg);
    const ord = (a, b) => peso(b) - peso(a) || Number(a.semana) - Number(b.semana);
    const pend = bonus.filter((x) => !x.feito && peso(x) >= 2).sort(ord);
    const baixa = bonus.filter((x) => !x.feito && peso(x) <= 1).sort(ord);
    const bf = (a) => ({ flex: 1, padding: "9px 6px", fontSize: 12.5, cursor: "pointer", fontFamily: SANS,
        border: `1px solid ${a ? C.acento : C.line}`, background: a ? C.acentoSuave : "transparent", color: a ? C.acento : C.ink2, fontWeight: a ? 600 : 400 });
    return (React.createElement("div", null,
        React.createElement(SecaoTitulo, { texto: "Banca de refer\u00EAncia" }),
        React.createElement("div", { style: CARTAO },
            React.createElement("div", { style: { display: "flex", gap: 7 } }, [["usp", "USP-SP"], ["unifesp", "Unifesp"], ["ambas", "Ambas"]].map(([k, l]) => (React.createElement("button", { key: k, onClick: () => setCfg({ ...cfg, bancaFoco: k }), style: bf(cfg.bancaFoco === k) }, l)))),
            React.createElement("div", { style: { ...nota(10), display: "flex", alignItems: "center", gap: 6 } },
                React.createElement("span", { style: { flex: 1 } },
                    pend.length,
                    " b\u00F4nus priorit\u00E1rias \u00B7 ",
                    baixa.length,
                    " de baixa prioridade"),
                React.createElement(BotaoInfo, { aberto: info, alternar: () => setInfo(!info), rotulo: "Como as b\u00F4nus entram na agenda" })),
            info && React.createElement("div", { style: { ...nota(6), paddingLeft: 10, borderLeft: `2px solid ${C.line}` } }, "Todas entram na agenda a 3 pontos cada; as de at\u00E9 uma estrela s\u00F3 depois que as demais couberem. Uma estrela significa duas ou tr\u00EAs quest\u00F5es entre 2021 e 2025; nenhuma estrela, menos de duas naquela banca. S\u00E3o o fim da fila, n\u00E3o conte\u00FAdo descartado.")),
        React.createElement(SecaoTitulo, { texto: "Fila de aulas b\u00F4nus" }),
        (verFila ? pend : pend.slice(0, BONUS_VISIVEIS)).map((x) => (React.createElement("div", { key: x.id, style: { background: C.surface, padding: "10px 12px", marginBottom: 6, borderLeft: `3px solid ${C.star}`,
                display: "flex", gap: 11, alignItems: "flex-start" } },
            React.createElement(BotaoMarcar, { onClick: () => toggle(x.id), rotulo: `Marcar ${x.nome} como feita`, cor: C.star, tam: 24, raio: 4, topo: 1, fonte: 13 }),
            React.createElement("div", { style: { flex: 1, minWidth: 0 } },
                React.createElement("div", { style: { fontSize: 14, lineHeight: 1.35 } }, x.nome),
                React.createElement("div", { style: { fontSize: 11.5, color: C.ink2, marginTop: 3 } },
                    "Semana ",
                    x.semana,
                    " \u00B7 ",
                    React.createElement("span", { style: { color: C.star } }, "★".repeat(peso(x))),
                    cfg.bancaFoco === "ambas" && React.createElement("span", null,
                        " \u00B7 USP ",
                        x.usp || "–",
                        " / Unifesp ",
                        x.uni || "–"),
                    x.extra && React.createElement("span", { style: { color: C.amber } }, " \u00B7 semana estimada")))))),
        pend.length > BONUS_VISIVEIS && React.createElement("button", { onClick: () => setVerFila(!verFila), "aria-expanded": verFila, style: { ...BOTAO2, width: "100%", marginTop: 2, borderColor: C.line, color: C.ink2, fontSize: 13 } }, verFila ? "Mostrar só as primeiras" : `Ver as outras ${pend.length - BONUS_VISIVEIS} da fila`),
        pend.length === 0 && React.createElement(Vazio, { texto: "Nenhuma b\u00F4nus priorit\u00E1ria pendente." }),
        React.createElement(SecaoTitulo, { texto: `Baixa prioridade · ${baixa.length}` }),
        React.createElement("div", { style: { background: C.surface, padding: "11px 12px" } },
            React.createElement("button", { onClick: () => setVerTudo(!verTudo), style: { border: "none", background: "none", color: C.acento,
                    fontSize: 13, cursor: "pointer", padding: 0, textDecoration: "underline", minHeight: 44, display: "block" } }, verTudo ? "ocultar" : "mostrar lista"),
            verTudo && React.createElement("div", { style: { marginTop: 9 } }, baixa.map((x) => (React.createElement("div", { key: x.id, style: { display: "flex", gap: 9, alignItems: "flex-start", marginTop: 7 } },
                React.createElement(BotaoMarcar, { onClick: () => toggle(x.id), rotulo: `Marcar ${x.nome} como feita`, cor: C.line, tam: 20, raio: 3, topo: 1, fonte: 12 }),
                React.createElement("div", { style: { fontSize: 13, color: C.ink2, lineHeight: 1.4 } },
                    x.nome,
                    React.createElement("span", { style: { color: C.ink3 } },
                        " \u00B7 S",
                        x.semana),
                    peso(x) === 1 && React.createElement("span", { style: { color: C.star } }, " \u2605")))))))));
}
/* ---------- MAPA ---------- */
// desempenho em questões: totais por grande área e por banca, e registro de um bloco avulso
function Desempenho({ blocos, questoes = {}, registrarQuestoes }) {
    const [novo, setNovo] = useState(false);
    const [tema, setTema] = useState("");
    const porId = Object.fromEntries(blocos.map((b) => [b.id, b]));
    const regs = Object.entries(questoes).map(([id, r]) => ({ id, ...r, area: (porId[r.blocoId] || {}).area || r.area || "OUTRAS" }));
    const soma = (l) => l.reduce((a, r) => ({ feitas: a.feitas + (r.feitas || 0), acertos: a.acertos + (r.acertos || 0) }), { feitas: 0, acertos: 0 });
    const areas = [...Object.keys(AREAS), "OUTRAS"].map((a) => [a, soma(regs.filter((r) => r.area === a))]).filter(([, t]) => t.feitas > 0);
    const bancas = BANCAS.filter(Boolean).map((b) => [b, soma(regs.filter((r) => r.banca === b))]).filter(([, t]) => t.feitas > 0);
    const geral = soma(regs);
    const linha = (rot, t, cor) => (React.createElement("div", { key: rot, style: { display: "flex", alignItems: "center", gap: 8, fontSize: 12.5, marginBottom: 5 } },
        React.createElement("span", { style: { width: 92, color: cor || C.ink2, flexShrink: 0 } }, rot),
        React.createElement("span", { style: { flex: 1, height: 6, background: C.line, borderRadius: 3 } },
            React.createElement("span", { style: { display: "block", width: pctAcerto(t) + "%", height: "100%", background: corDoProgresso(pctAcerto(t) / 100), borderRadius: 3 } })),
        React.createElement("span", { style: { width: 92, textAlign: "right", color: C.ink2, flexShrink: 0 } },
            t.acertos,
            "/",
            t.feitas,
            " \u00B7 ",
            pctAcerto(t),
            "%")));
    return (React.createElement(React.Fragment, null,
        React.createElement(SecaoTitulo, { texto: `Desempenho em questões${geral.feitas ? ` · ${pctAcerto(geral)}% de ${geral.feitas}` : ""}` }),
        React.createElement("div", { style: CARTAO },
            !geral.feitas && React.createElement("div", { style: nota(0) }, "Nenhum bloco registrado ainda. Ao concluir quest\u00F5es ou revis\u00F5es na aba Semana, toque em \u201Cacertos\u201D; ou registre aqui um bloco avulso."),
            areas.map(([a, t]) => linha(a.charAt(0) + a.slice(1).toLowerCase(), t, areaColor(a))),
            bancas.length > 0 && React.createElement("div", { style: { borderTop: `1px solid ${C.line}`, margin: "8px 0", paddingTop: 8 } }, bancas.map(([b, t]) => linha(b, t))),
            !novo ? React.createElement("button", { style: { ...BOTAO2, marginTop: 8, width: "100%" }, onClick: () => setNovo(true) }, "Registrar bloco avulso")
                : React.createElement("div", { style: { marginTop: 8 } },
                    React.createElement("select", { "aria-label": "Tema", style: CAMPO, value: tema, onChange: (e) => setTema(e.target.value) },
                        React.createElement("option", { value: "" }, "Escolha o tema"),
                        blocos.map((b) => React.createElement("option", { key: b.id, value: b.id },
                            b.semana,
                            " \u00B7 ",
                            b.tema))),
                    tema && React.createElement(FormQuestoes, { inicial: {}, cancelar: () => { setNovo(false); setTema(""); }, salvar: (v) => {
                            const b = porId[tema];
                            registrarQuestoes("q_avulso_" + Date.now().toString(36), { ...v, blocoId: b.id, tema: b.tema, area: b.area, etapa: "avulso" });
                            setNovo(false);
                            setTema("");
                        } }),
                    !tema && React.createElement("button", { style: { ...BOTAO2, marginTop: 8 }, onClick: () => setNovo(false) }, "Cancelar")))));
}
function Mapa({ blocos, recuar, avancar, cfg, adiados, questoes = {}, registrarQuestoes }) {
    const passo = { width: 34, height: 34, borderRadius: 8, border: `1px solid ${C.line}`, background: "transparent", color: C.ink,
        fontSize: 17, lineHeight: 1, cursor: "pointer", padding: 0, fontFamily: SANS };
    const [verConcluidas, setVerConcluidas] = useState(false);
    const [verFuturas, setVerFuturas] = useState(false);
    // cada semana fechada numa linha (temas e %), aberta com um toque; a atual começa aberta (3.0.1)
    const [abertas, setAbertas] = useState(() => new Set([cfg.semanaAtual]));
    const alternarSemana = (n) => setAbertas((a) => { const x = new Set(a); x.has(n) ? x.delete(n) : x.add(n); return x; });
    const porSemana = {};
    blocos.forEach((b) => { var _a; return (porSemana[_a = b.semana] || (porSemana[_a] = [])).push(b); });
    // acerto acumulado de cada tema
    const acerto = {};
    Object.values(questoes).forEach((r) => { var _a; const t = (acerto[_a = r.blocoId] || (acerto[_a] = { feitas: 0, acertos: 0 })); t.feitas += r.feitas || 0; t.acertos += r.acertos || 0; });
    return (React.createElement("div", null,
        registrarQuestoes && React.createElement(Desempenho, { blocos: blocos, questoes: questoes, registrarQuestoes: registrarQuestoes }),
        React.createElement(SecaoTitulo, { texto: `${Object.keys(porSemana).length} semanas · você está na ${cfg.semanaAtual}` }),
        React.createElement("div", { style: { fontSize: 12, color: C.ink2, margin: "-2px 0 10px", lineHeight: 1.5 } }, "Em cada mat\u00E9ria, + marca a etapa atual como feita e \u2212 desmarca a \u00FAltima, restaurando as datas anteriores."),
        (() => {
            const n = Object.values(porSemana).filter((l) => l.every((b) => b.etapa >= CONCLUIDO)).length;
            return n > 0 && React.createElement("button", { onClick: () => setVerConcluidas(!verConcluidas), "aria-expanded": verConcluidas, style: { ...BOTAO2, width: "100%", marginBottom: 10, borderColor: C.line, color: C.ink2, fontSize: 13 } }, verConcluidas ? `Esconder as ${n} semanas concluídas` : `Mostrar as ${n} semanas concluídas`);
        })(),
        (() => {
            // semanas com o que fazer: até 2 depois da atual à vista; as seguintes num toque (3.0.1)
            const comAfazer = Object.keys(porSemana).sort().filter((s) => verConcluidas || !porSemana[s].every((b) => b.etapa >= CONCLUIDO));
            const longe = comAfazer.filter((s) => Number(s) > cfg.semanaAtual + 2);
            const lista = verFuturas ? comAfazer : comAfazer.filter((s) => Number(s) <= cfg.semanaAtual + 2);
            return React.createElement(React.Fragment, null,
                lista.map((s) => {
                    const itens = porSemana[s];
                    const media = itens.reduce((x, b) => x + Math.min(b.etapa, CONCLUIDO), 0) / (itens.length * CONCLUIDO);
                    const atual = Number(s) === cfg.semanaAtual, aberta = abertas.has(Number(s));
                    return (React.createElement("div", { key: s, style: { background: C.surface, marginBottom: 6, borderRadius: 12, outline: atual ? `1.5px solid ${C.acento}` : "none" } },
                        React.createElement("button", { onClick: () => alternarSemana(Number(s)), "aria-expanded": aberta, style: { display: "block", width: "100%", border: "none", background: "none", padding: "10px 12px 9px", cursor: "pointer",
                                textAlign: "left", color: "inherit", fontFamily: SANS, minHeight: 44 } },
                            React.createElement("div", { style: { display: "flex", justifyContent: "space-between", gap: 8, fontSize: 12, color: atual ? C.acento : C.ink2 } },
                                React.createElement("span", null,
                                    "Semana ",
                                    s,
                                    atual ? " · atual" : ""),
                                React.createElement("span", null,
                                    Math.round(media * 100),
                                    "% ",
                                    React.createElement("span", { "aria-hidden": "true" }, aberta ? "▾" : "▸"))),
                            !aberta && React.createElement("div", { style: { fontSize: 13, color: C.ink, marginTop: 3, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" } }, itens.map((b) => b.tema).join(" · ")),
                            React.createElement("div", { style: { height: 3, background: C.line, marginTop: 6 } },
                                React.createElement("div", { style: { width: media * 100 + "%", height: "100%", background: C.acento } }))),
                        aberta && React.createElement("div", { style: { padding: "0 12px 8px" } }, itens.map((b) => (React.createElement("div", { key: b.id, style: { display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, fontSize: 13.5, lineHeight: 1.45, marginBottom: 5 } },
                            React.createElement("span", { style: { borderLeft: `3px solid ${areaColor(b.area)}`, paddingLeft: 7 } },
                                b.tema,
                                adiados[b.id + ":" + b.etapa] ? React.createElement("span", { style: { color: C.amber } },
                                    " \u00B7 adiada ",
                                    adiados[b.id + ":" + b.etapa],
                                    "\u00D7") : null,
                                acerto[b.id] && acerto[b.id].feitas > 0 ? React.createElement("span", { style: { color: corDoProgresso(pctAcerto(acerto[b.id]) / 100), fontSize: 11.5 } },
                                    " \u00B7 ",
                                    pctAcerto(acerto[b.id]),
                                    "% em ",
                                    acerto[b.id].feitas) : null),
                            React.createElement("span", { style: { display: "flex", alignItems: "center", gap: 4, flexShrink: 0 } },
                                React.createElement("button", { onClick: () => recuar(b.id), disabled: b.etapa === 0, "aria-label": "Recuar etapa", title: "Desmarcar a \u00FAltima etapa", style: { ...passo, opacity: b.etapa === 0 ? 0.3 : 1 } }, "\u2212"),
                                React.createElement("span", { style: { fontSize: 11.5, whiteSpace: "nowrap", minWidth: 78, textAlign: "center",
                                        color: b.etapa >= CONCLUIDO ? C.ok : b.etapa === 0 ? C.red : C.ink2 } }, b.etapa >= CONCLUIDO ? "concluído" : b.etapa === 0 ? "aula pendente" : ESCADA[b.etapa].nome.replace("Revisão ", "R ").replace("Questões pós-aula", "questões")),
                                React.createElement("button", { onClick: () => avancar(b.id), disabled: b.etapa >= CONCLUIDO, "aria-label": "Avan\u00E7ar etapa", title: "Marcar a etapa atual como feita", style: { ...passo, opacity: b.etapa >= CONCLUIDO ? 0.3 : 1 } }, "+"))))))));
                }),
                longe.length > 0 && React.createElement("button", { onClick: () => setVerFuturas(!verFuturas), "aria-expanded": verFuturas, style: { ...BOTAO2, width: "100%", marginTop: 2, borderColor: C.line, color: C.ink2, fontSize: 13 } }, verFuturas ? "Esconder as semanas seguintes" : `Mostrar as ${longe.length} semanas seguintes (${Number(longe[0])} a ${Number(longe[longe.length - 1])})`));
        })()));
}
/* ---------- DADOS ---------- */
function PainelSync({ sync }) {
    const [email, setEmail] = useState("");
    const [senha, setSenha] = useState("");
    const configurado = !!(window.FIREBASE_CONFIG && window.FIREBASE_CONFIG.apiKey);
    const [t, cor] = ROTULO_SYNC[sync.status] || ROTULO_SYNC.local;
    return (React.createElement("div", { style: CARTAO },
        React.createElement("div", { style: { fontSize: 13, color: cor, marginBottom: 10 } },
            "\u25CF ",
            t),
        !configurado && (React.createElement("div", { style: { fontSize: 12.5, color: C.ink2, lineHeight: 1.55 } },
            "O Firebase ainda n\u00E3o foi configurado, ent\u00E3o o progresso fica s\u00F3 neste aparelho. Siga o LEIA-ME para preencher o arquivo ",
            React.createElement("code", null, "firebase-config.js"),
            ".")),
        configurado && sync.user && (React.createElement(React.Fragment, null,
            React.createElement("div", { style: { fontSize: 13, lineHeight: 1.5 } },
                "Conectado como ",
                sync.user.email || sync.user.nome),
            React.createElement("div", { style: nota(6) }, "Sem internet, as marca\u00E7\u00F5es ficam guardadas no aparelho e s\u00E3o enviadas quando a conex\u00E3o voltar."),
            React.createElement("button", { style: { ...BOTAO2, marginTop: 11, width: "100%" }, onClick: () => Sync.sair() }, "Sair"))),
        configurado && !sync.user && sync.status !== "conectando" && sync.status !== "indisponivel" && (React.createElement(React.Fragment, null,
            React.createElement("button", { style: { ...BOTAO, width: "100%" }, onClick: () => Sync.entrarGoogle() }, "Entrar com Google"),
            React.createElement("div", { style: { fontSize: 11.5, color: C.ink2, margin: "12px 0 6px", textAlign: "center" } }, "ou com e-mail e senha"),
            React.createElement("input", { style: CAMPO, type: "email", placeholder: "e-mail", value: email, onChange: (e) => setEmail(e.target.value) }),
            React.createElement("input", { style: { ...CAMPO, marginTop: 7 }, type: "password", placeholder: "senha (m\u00EDn. 6 caracteres)", value: senha, onChange: (e) => setSenha(e.target.value) }),
            React.createElement("div", { style: { display: "flex", gap: 7, marginTop: 8 } },
                React.createElement("button", { style: { ...BOTAO2, flex: 1 }, onClick: () => Sync.entrarEmail(email, senha, false) }, "Entrar"),
                React.createElement("button", { style: { ...BOTAO2, flex: 1 }, onClick: () => Sync.entrarEmail(email, senha, true) }, "Criar conta")),
            React.createElement("div", { style: nota(9) }, "Use a mesma conta nos dois aparelhos. O login precisa de internet s\u00F3 na primeira vez."))),
        sync.erro && React.createElement("div", { style: { fontSize: 12.5, color: C.red, marginTop: 10, lineHeight: 1.5 } }, sync.erro)));
}
function PainelVersao() {
    const tem = useAtualizacao();
    const [info, setInfo] = useState(null);
    const [busy, setBusy] = useState(false);
    const verificar = async () => {
        setBusy(true);
        const r = await Atualizador.verificar();
        setInfo(r ? r : { erro: true });
        setBusy(false);
    };
    return (React.createElement("div", { style: CARTAO },
        React.createElement("div", { style: { fontSize: 13 } },
            "Vers\u00E3o instalada: ",
            APP_VERSION),
        tem ? (React.createElement("button", { style: { ...BOTAO2, marginTop: 11, width: "100%", background: C.acento, color: C.base, border: "none" }, onClick: () => Atualizador.aplicar() }, "Instalar nova vers\u00E3o")) : (React.createElement("button", { style: { ...BOTAO2, marginTop: 11, width: "100%" }, onClick: verificar, disabled: busy }, busy ? "Verificando…" : "Verificar atualização")),
        info && !info.erro && (React.createElement("div", { style: { fontSize: 12.5, color: C.ink2, marginTop: 9, lineHeight: 1.5 } },
            "Vers\u00E3o publicada: ",
            info.versao,
            info.versao === APP_VERSION ? " · você já está na mais recente." : " · baixando; o aviso de atualização aparece em instantes.",
            info.notas && React.createElement(React.Fragment, null,
                React.createElement("br", null),
                info.notas))),
        info && info.erro && React.createElement("div", { style: { fontSize: 12.5, color: C.amber, marginTop: 9 } }, "Sem conex\u00E3o para verificar agora."),
        React.createElement("div", { style: nota(9) }, "O app tamb\u00E9m verifica sozinho ao abrir e a cada hora. Seu progresso n\u00E3o \u00E9 afetado pelas atualiza\u00E7\u00F5es.")));
}
function PainelAnki({ cfg, setCfg, blocos, lerAnki, ankiMsg, locAnki: loc, setLocAnki }) {
    const [msg, setMsg] = useState("");
    const [busy, setBusy] = useState(false);
    const [verMapa, setVerMapa] = useState(false);
    const [pasta, setPasta] = useState(AnkiLocal.nomePasta);
    const entrada = useRef(null);
    const mapa = cfg.ankiMapa || {};
    const nAssoc = blocos.filter((b) => (mapa[b.id] || []).length).length;
    const usados = new Set(Object.values(mapa).flat());
    const fonte = fonteAnki(loc);
    const atualizarLoc = (o) => setLocAnki(o);
    const setMapa = (m) => setCfg({ ...cfg, ankiMapa: m });
    const ocupado = async (f) => { setBusy(true); setMsg(""); try {
        return await f();
    }
    catch (e) {
        setMsg(e.name === "AbortError" ? "" : e.message);
        return null;
    }
    finally {
        setBusy(false);
    } };
    const buscarBaralhos = () => ocupado(async () => {
        const lista = await Anki.baralhos(loc.url);
        atualizarLoc({ baralhos: lista });
        setMsg(`${lista.length} baralhos encontrados.`);
        return lista;
    });
    const associar = async () => {
        // AnkiConnect: busca agora; pasta/arquivo: usa os baralhos da última leitura da coleção
        const lista = fonte === "conectar" ? (loc.baralhos.length ? loc.baralhos : await buscarBaralhos()) : loc.baralhos;
        if (!lista || !lista.length) {
            setMsg(fonte === "conectar" ? "" : "Leia a coleção uma vez primeiro (botão “Ler do Anki”).");
            return;
        }
        const novo = { ...associarAutomatico(blocos, lista) };
        Object.keys(mapa).forEach((k) => { if ((mapa[k] || []).length)
            novo[k] = mapa[k]; }); // mantém o que você já ajustou
        setMapa(novo);
        setMsg(`${blocos.filter((b) => (novo[b.id] || []).length).length} de ${blocos.length} aulas associadas. Confira a lista abaixo.`);
        setVerMapa(true);
    };
    const conectar = () => ocupado(async () => {
        const nome = await AnkiLocal.conectarPasta();
        setPasta(nome);
        setMsg(`Pasta “${nome}” conectada.`);
        await lerAnki({ manual: true });
    });
    const FONTES = [["pasta", "AnkiDroid neste aparelho (pasta)"], ["arquivo", "Arquivo exportado do Anki"], ["conectar", "Anki no computador (AnkiConnect)"]];
    const porSemana = {};
    blocos.forEach((b) => { var _a; return (porSemana[_a = b.semana] || (porSemana[_a] = [])).push(b); });
    const chip = { display: "inline-flex", alignItems: "center", gap: 6, fontSize: 11.5, padding: "3px 4px 3px 8px",
        border: `1px solid ${C.line}`, color: C.card, margin: "4px 5px 0 0", maxWidth: "100%" };
    return (React.createElement("div", { style: CARTAO },
        cfgCartoes(cfg).ativo && React.createElement("div", { style: { fontSize: 12.5, color: C.amber, marginBottom: 10, lineHeight: 1.45 } }, "Os flashcards do app est\u00E3o ativos (aba Cart\u00F5es): a leitura do Anki fica desligada. A associa\u00E7\u00E3o aula \u2192 baralho abaixo continua valendo, agora com os baralhos do app."),
        React.createElement(Opcao, { marcada: loc.ativo, aoMudar: (v) => {
                atualizarLoc({ ativo: v, fonte });
                if (!v && cfg.ankiLeitor && cfg.ankiLeitor.id === idAparelho())
                    setCfg({ ...cfg, ankiLeitor: null }); // libera a vez
            } }, "Ler do Anki neste aparelho"),
        React.createElement("div", { style: nota(7) }, "As contagens lidas aqui chegam aos outros aparelhos pela sincroniza\u00E7\u00E3o: basta ativar em um deles."),
        loc.ativo && (React.createElement(React.Fragment, null,
            React.createElement("div", { role: "radiogroup", "aria-label": "De onde ler", style: { display: "grid", gap: 8, marginTop: 12 } }, FONTES.map(([v, t]) => (React.createElement("label", { key: v, style: { display: "flex", alignItems: "center", gap: 9, fontSize: 13, cursor: "pointer" } },
                React.createElement("input", { type: "radio", name: "fonte-anki", checked: fonte === v, onChange: () => atualizarLoc({ fonte: v }), style: { accentColor: C.acento, width: 17, height: 17, flexShrink: 0 } }),
                t)))),
            outroLeitor(cfg) && React.createElement("div", { style: { ...nota(9), color: C.amber } },
                "As contagens v\u00EAm agora do ",
                outroLeitor(cfg).nome,
                ". Uma leitura feita aqui (bot\u00E3o abaixo ou \u201CLer do Anki\u201D na semana) passa a leitura para este aparelho."),
            fonte === "pasta" && (temPasta() ? React.createElement(React.Fragment, null,
                React.createElement("div", { style: nota(9) },
                    "Uma vez s\u00F3: toque em conectar e escolha a pasta ",
                    React.createElement("b", null, "AnkiDroid"),
                    " (Armazenamento interno \u203A AnkiDroid). O app s\u00F3 l\u00EA a pasta; nunca altera a sua cole\u00E7\u00E3o. Depois, a leitura acontece ao abrir o app e ao voltar do AnkiDroid."),
                React.createElement("button", { style: { ...BOTAO2, marginTop: 9, width: "100%" }, disabled: busy, onClick: conectar }, pasta ? `Pasta conectada: ${pasta} · trocar` : "Conectar pasta do AnkiDroid")) : React.createElement("div", { style: { ...nota(9), color: C.amber } }, "Este navegador n\u00E3o permite ler pastas. Use \u201CArquivo exportado\u201D (ou atualize o Chrome para a vers\u00E3o 132 ou mais nova).")),
            fonte === "arquivo" && React.createElement(React.Fragment, null,
                React.createElement("div", { style: nota(9) },
                    "No AnkiDroid: \u22EE \u203A ",
                    React.createElement("b", null, "Exportar cole\u00E7\u00E3o"),
                    " (sem m\u00EDdia) e compartilhe com ",
                    React.createElement("b", null, "Estudos"),
                    "; ou salve o arquivo e escolha-o aqui. Tamb\u00E9m servem os backups do AnkiDroid (pasta AnkiDroid \u203A backup)."),
                React.createElement("button", { style: { ...BOTAO2, marginTop: 9, width: "100%" }, disabled: busy, onClick: () => entrada.current.click() }, "Escolher arquivo exportado"),
                React.createElement("input", { ref: entrada, type: "file", style: { display: "none" }, onChange: (e) => { const f = e.target.files[0]; e.target.value = ""; if (f)
                        ocupado(() => lerAnki({ arquivo: f, manual: true })); } })),
            fonte === "conectar" && React.createElement(React.Fragment, null,
                React.createElement("label", { style: { ...rotulo, marginTop: 11 } }, "Endere\u00E7o do AnkiConnect"),
                React.createElement("input", { style: { ...CAMPO, marginTop: 4 }, value: loc.url, onChange: (e) => atualizarLoc({ url: e.target.value.trim() }) }),
                React.createElement("button", { style: { ...BOTAO2, marginTop: 9, width: "100%" }, disabled: busy, onClick: buscarBaralhos }, busy ? "Conectando…" : "Testar conexão")),
            React.createElement("div", { style: { display: "flex", gap: 7, marginTop: 9, flexWrap: "wrap" } },
                React.createElement("button", { style: { ...BOTAO, flex: 1 }, disabled: busy, onClick: associar }, "Associar baralhos"),
                fonte !== "arquivo" && React.createElement("button", { style: { ...BOTAO2, flex: 1 }, disabled: busy, onClick: () => ocupado(() => lerAnki({ manual: true })) }, "Ler do Anki agora")))),
        React.createElement("div", { role: "status", "aria-live": "polite" },
            msg && React.createElement("div", { style: { fontSize: 12.5, color: C.acento, marginTop: 9, lineHeight: 1.5 } }, msg),
            loc.ativo && ankiMsg && React.createElement("div", { style: { fontSize: 12.5, color: C.ink2, marginTop: 6, lineHeight: 1.5 } }, ankiMsg)),
        React.createElement("div", { style: { marginTop: 13 } },
            React.createElement(Opcao, { marcada: cfg.ankiAuto, aoMudar: (v) => setCfg({ ...cfg, ankiAuto: v }), cor: C.card }, "Marcar a revis\u00E3o sozinho quando o baralho zerar")),
        React.createElement("div", { style: nota(7) }, "A revis\u00E3o de flashcards \u00E9 marcada quando o baralho do tema n\u00E3o tem mais cart\u00F5es vencidos e voc\u00EA revisou pelo menos um cart\u00E3o dele desde s\u00E1bado."),
        React.createElement("button", { onClick: () => setVerMapa(!verMapa), style: { border: "none", background: "none", color: C.acento, fontSize: 13,
                cursor: "pointer", padding: 0, marginTop: 12, textDecoration: "underline" } }, verMapa ? "Ocultar associações" : `Ver associações (${nAssoc} de ${blocos.length} aulas)`),
        verMapa && (React.createElement("div", { style: { marginTop: 8 } },
            Object.keys(porSemana).sort().map((sem) => (React.createElement("div", { key: sem, style: { borderTop: `1px solid ${C.line}`, padding: "7px 0" } },
                React.createElement("div", { style: { fontSize: 12, color: C.ink2 } },
                    "Semana ",
                    sem),
                porSemana[sem].map((b) => {
                    const decks = mapa[b.id] || [];
                    return (React.createElement("div", { key: b.id, style: { marginTop: 6 } },
                        React.createElement("div", { style: { fontSize: 13, color: decks.length ? C.ink : C.amber } }, b.tema),
                        React.createElement("div", null, decks.map((d) => (React.createElement("span", { key: d, style: chip },
                            React.createElement("span", { style: { overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" } }, d.split("::").pop()),
                            React.createElement("button", { "aria-label": "Remover baralho", onClick: () => setMapa({ ...mapa, [b.id]: decks.filter((x) => x !== d) }), style: { border: "none", background: "none", color: C.ink2, cursor: "pointer", padding: "0 3px", fontSize: 12 } }, "\u2715"))))),
                        loc.baralhos.length > 0 && (React.createElement("select", { value: "", onChange: (e) => e.target.value && setMapa({ ...mapa, [b.id]: [...decks, e.target.value] }), style: { ...CAMPO, fontSize: 12.5, padding: "5px 6px", marginTop: 5 } },
                            React.createElement("option", { value: "" }, "+ adicionar baralho"),
                            loc.baralhos.filter((d) => !decks.includes(d)).map((d) => (React.createElement("option", { key: d, value: d },
                                usados.has(d) ? "• " : "",
                                d)))))));
                })))),
            loc.baralhos.length > 0 && (() => {
                const livres = loc.baralhos.filter((d) => !usados.has(d));
                return livres.length > 0 && (React.createElement("div", { style: { borderTop: `1px solid ${C.line}`, paddingTop: 8, marginTop: 4 } },
                    React.createElement("div", { style: { fontSize: 12, color: C.ink2 } },
                        "Baralhos sem aula (",
                        livres.length,
                        ")"),
                    React.createElement("div", { style: { fontSize: 12.5, color: C.amber, lineHeight: 1.6, marginTop: 3 } }, livres.map((d) => d.split("::").pop()).join(" · "))));
            })(),
            React.createElement("div", { style: { fontSize: 11.5, color: C.ink2, marginTop: 8, lineHeight: 1.5 } }, "Aulas em amarelo est\u00E3o sem baralho. Na lista de adicionar, \"\u2022\" indica baralho j\u00E1 usado em outra aula. Um mesmo baralho pode servir a duas aulas (ex.: Trauma I e II).")))));
}
// curso ativo e importação de outro cronograma (CSV exportado do Notion ou JSON)
function PainelCurso({ curso, trocarCurso, blocos }) {
    const [nomeC, setNomeC] = useState("MED 2027");
    const [inicio, setInicio] = useState("2027-01-10");
    const [texto, setTexto] = useState("");
    const [res, setRes] = useState(null);
    const arquivo = useRef(null);
    const avaliar = (t) => { setTexto(t); setRes(t.trim() ? montarCurso(t, { nome: nomeC, inicio }) : null); };
    const semanas = ordemDe(cronoDe(curso));
    return (React.createElement("div", { style: CARTAO },
        React.createElement("div", { style: { fontSize: 13.5 } },
            "Curso ativo: ",
            React.createElement("b", null, nomeDoCurso(curso))),
        React.createElement("div", { style: nota(4) },
            blocos.length,
            " aulas em ",
            semanas.length,
            " semanas",
            curso && curso.inicio ? ` · início em ${fmt(curso.inicio)}` : ""),
        React.createElement("div", { style: { marginTop: 12, borderTop: `1px solid ${C.line}`, paddingTop: 12 } },
            React.createElement("div", { style: { fontSize: 13 } }, "Importar outro cronograma"),
            React.createElement("div", { style: nota(4) }, "CSV exportado do Notion (colunas de semana, \u00E1rea, aula e aulas b\u00F4nus) ou JSON. As estrelas das b\u00F4nus e as trilhas de quest\u00F5es v\u00EAm do MEDCURSO 2026 quando o t\u00EDtulo coincide."),
            React.createElement("label", { style: { ...rotulo, marginTop: 10 } }, "Nome do curso"),
            React.createElement("input", { style: { ...CAMPO, marginTop: 5 }, value: nomeC, onChange: (e) => { setNomeC(e.target.value); if (texto)
                    setRes(montarCurso(texto, { nome: e.target.value, inicio })); } }),
            React.createElement("label", { style: { ...rotulo, marginTop: 10 } }, "In\u00EDcio do curso"),
            React.createElement("input", { style: { ...CAMPO, marginTop: 5 }, type: "date", value: inicio, onChange: (e) => { setInicio(e.target.value); if (texto)
                    setRes(montarCurso(texto, { nome: nomeC, inicio: e.target.value })); } }),
            inicio && React.createElement("div", { style: nota(5) },
                "A semana do app come\u00E7a no s\u00E1bado: a semana 1 vai de ",
                fmt(sabado(inicio)),
                " a ",
                fmt(addDays(sabado(inicio), 6)),
                "."),
            React.createElement("div", { style: { display: "flex", gap: 7, marginTop: 10 } },
                React.createElement("button", { style: BOTAO2, onClick: () => arquivo.current.click() }, "Escolher arquivo"),
                React.createElement("input", { ref: arquivo, type: "file", accept: ".csv,.tsv,.txt,.json,text/csv,application/json", style: { display: "none" }, onChange: async (e) => { const f = e.target.files[0]; e.target.value = ""; if (f)
                        avaliar(await f.text()); } })),
            React.createElement("textarea", { rows: 3, style: { ...CAMPO, marginTop: 8, fontFamily: "monospace", fontSize: 12 }, placeholder: "\u2026ou cole aqui o CSV ou o JSON", value: texto, onChange: (e) => avaliar(e.target.value) }),
            res && res.erro && React.createElement("div", { style: { fontSize: 12.5, color: C.red, marginTop: 8 } }, res.erro),
            res && res.curso && (React.createElement("div", { style: { marginTop: 10 } },
                React.createElement(Aviso, { cor: C.card, fundo: C.noite },
                    React.createElement("b", null, res.curso.nome),
                    ": ",
                    res.resumo.aulas,
                    " aulas em ",
                    res.resumo.semanas,
                    " semanas \u00B7 ",
                    res.resumo.bonus,
                    " aulas b\u00F4nus,",
                    " ",
                    res.resumo.comEstrelas,
                    " com estrelas de banca.",
                    res.resumo.trilhaHerdada > 0 && React.createElement(React.Fragment, null,
                        " Trilha de quest\u00F5es herdada em ",
                        res.resumo.trilhaHerdada,
                        " aulas."),
                    res.resumo.semArea > 0 && React.createElement("span", { style: { color: C.amber } },
                        " ",
                        res.resumo.semArea,
                        " aulas sem \u00E1rea reconhecida entraram como Cl\u00EDnica."),
                    React.createElement("div", { style: { marginTop: 6, color: C.ink2 } },
                        "Primeiras aulas: ",
                        res.curso.crono.slice(0, 3).map((c) => `${c[0]} · ${c[2]}`).join("; "))),
                React.createElement("button", { style: { ...BOTAO, marginTop: 10, width: "100%" }, onClick: () => {
                        if (!window.confirm(`Ativar ${res.curso.nome}?\n\nO progresso de ${nomeDoCurso(curso)} vai para um backup, baixado agora, ` +
                            "e o novo cronograma começa do zero. Histórico semanal, escala, questões e ajustes continuam."))
                            return;
                        trocarCurso({ ...res.curso, inicio });
                        setTexto("");
                        setRes(null);
                    } }, "Ativar este cronograma"))))));
}
// blocos do internato (na ordem, com a duração de cada um) e perfis de carga
function PreencherUnifesp({ preencher }) {
    const [g, setG] = useState("F"), [sub, setSub] = useState("2");
    const campo = { ...CAMPO, padding: "7px 8px", fontSize: 13.5, width: "auto" };
    return (React.createElement("div", { style: { marginBottom: 12, paddingBottom: 12, borderBottom: `1px solid ${C.line}` } },
        React.createElement("div", { style: { fontSize: 13 } }, "Calend\u00E1rio do 6\u00BA ano \u00B7 EPM/Unifesp 2027"),
        React.createElement("div", { style: { display: "flex", gap: 7, marginTop: 8, alignItems: "center", flexWrap: "wrap" } },
            React.createElement("label", { style: { fontSize: 12, color: C.ink2 } },
                "Grupo",
                " ",
                React.createElement("select", { "aria-label": "Grupo do internato", style: campo, value: g, onChange: (e) => setG(e.target.value) }, "ABCDEFGHIJ".split("").map((x) => React.createElement("option", { key: x }, x)))),
            React.createElement("label", { style: { fontSize: 12, color: C.ink2 } },
                "Subgrupo",
                " ",
                React.createElement("select", { "aria-label": "Subgrupo do internato", style: campo, value: sub, onChange: (e) => setSub(e.target.value) },
                    React.createElement("option", { value: "1" },
                        g,
                        "1"),
                    React.createElement("option", { value: "2" },
                        g,
                        "2"))),
            React.createElement("button", { style: { ...BOTAO2, padding: "7px 11px", fontSize: 12.5 }, onClick: () => preencher(blocosUnifesp2027(g, sub)) }, "Preencher os blocos")),
        React.createElement("div", { style: nota(5) }, "Rod\u00EDzios de 04/01 a 31/10/2027, com as f\u00E9rias de 31/05 a 06/06. Os perfis de carga s\u00E3o uma estimativa inicial (emerg\u00EAncias e UTI pesados, enfermarias m\u00E9dios): ajuste nos perfis abaixo. Os feriados de 27 e 28/05 entram como folga na escala de maio.")));
}
function PainelInternato({ cfg, setCfg }) {
    const it = cfg.internato || { inicio: "", blocos: [], perfis: {} };
    const perfis = perfisDe(cfg);
    // sobre a configuração mais recente (outro aparelho pode ter mudado algo enquanto a tela estava aberta)
    const salvar = (n) => setCfg((c) => ({ ...c, internato: { ...(c.internato || { inicio: "", blocos: [], perfis: {} }), ...n } }));
    const blocosDatados = blocosInternato({ ...cfg, internato: it.inicio ? it : { ...it, inicio: "2000-01-01" } });
    const mudarBloco = (i, campo, v) => salvar({ blocos: it.blocos.map((b, k) => (k === i ? { ...b, [campo]: v } : b)) });
    const mover = (i, d) => { const l = [...it.blocos], j = i + d; if (j < 0 || j >= l.length)
        return; [l[i], l[j]] = [l[j], l[i]]; salvar({ blocos: l }); };
    const [perfilAberto, setPerfilAberto] = useState("");
    const pequeno = { ...CAMPO, padding: "7px 8px", fontSize: 13.5 };
    const botaoMini = { width: 28, height: 30, border: `1px solid ${C.line}`, background: "transparent", color: C.ink2, borderRadius: 6,
        cursor: "pointer", padding: 0, fontSize: 13, flexShrink: 0 };
    return (React.createElement("div", { style: CARTAO },
        React.createElement(PreencherUnifesp, { preencher: (blocos) => {
                if (it.blocos.length && !window.confirm("Substituir os blocos atuais pelos do calendário?"))
                    return;
                salvar({ inicio: UNIFESP_2027.inicio, blocos: blocos.map((x, i) => ({ ...x, id: "u" + Date.now().toString(36) + i })) });
            } }),
        React.createElement("label", { style: { ...rotulo, marginTop: 12 } }, "In\u00EDcio do primeiro bloco"),
        React.createElement("input", { style: { ...CAMPO, marginTop: 5 }, type: "date", value: it.inicio || "", onChange: (e) => salvar({ inicio: e.target.value }) }),
        React.createElement("div", { style: nota(6) }, "Coloque os blocos na ordem, com a dura\u00E7\u00E3o em semanas. As datas de cada bloco saem da\u00ED."),
        it.blocos.map((b, i) => (React.createElement("div", { key: b.id, style: { borderTop: `1px solid ${C.line}`, marginTop: 10, paddingTop: 10 } },
            React.createElement("div", { style: { display: "flex", gap: 6, alignItems: "center" } },
                React.createElement("input", { "aria-label": "Nome do bloco", style: { ...pequeno, flex: 1 }, value: b.nome, onChange: (e) => mudarBloco(i, "nome", e.target.value) }),
                React.createElement("button", { "aria-label": "Subir bloco", style: botaoMini, onClick: () => mover(i, -1) }, "\u2191"),
                React.createElement("button", { "aria-label": "Descer bloco", style: botaoMini, onClick: () => mover(i, 1) }, "\u2193"),
                React.createElement("button", { "aria-label": "Remover bloco", style: { ...botaoMini, color: C.red }, onClick: () => salvar({ blocos: it.blocos.filter((_, k) => k !== i) }) }, "\u2715")),
            React.createElement("div", { style: { display: "flex", gap: 6, marginTop: 6 } },
                React.createElement("select", { "aria-label": "Perfil de carga", style: { ...pequeno, flex: 1.6 }, value: b.perfil, onChange: (e) => mudarBloco(i, "perfil", e.target.value) }, Object.entries(perfis).map(([k, p]) => React.createElement("option", { key: k, value: k }, p.nome))),
                React.createElement("input", { "aria-label": "Semanas", inputMode: "decimal", style: { ...pequeno, flex: 0.7 }, value: String(b.semanas ?? "").replace(".", ","), onChange: (e) => {
                        const t = e.target.value.replace(",", ".");
                        // aceita decimais durante a digitação ("1," → "1,5"); o cálculo das datas usa o número
                        if (/^\d{0,2}(\.\d?)?$/.test(t))
                            mudarBloco(i, "semanas", t === "" || t.endsWith(".") ? t : Number(t));
                    } }),
                React.createElement("span", { style: { fontSize: 12, color: C.ink2, alignSelf: "center" } }, "sem.")),
            it.inicio && blocosDatados[i] && React.createElement("div", { style: nota(5) },
                fmt(blocosDatados[i].ini),
                " a ",
                fmt(blocosDatados[i].fim))))),
        React.createElement("button", { style: { ...BOTAO2, marginTop: 12, width: "100%" }, onClick: () => salvar({
                blocos: [...it.blocos, { id: "i" + Date.now().toString(36), nome: `Bloco ${it.blocos.length + 1}`, perfil: "enfermaria", semanas: 8 }]
            }) }, "Acrescentar bloco"),
        cfg.internato && React.createElement("button", { style: { ...BOTAO2, marginTop: 8, width: "100%", color: C.red, borderColor: C.red }, onClick: () => { if (window.confirm("Desligar o internato? A capacidade volta a ser a fixa em pontos por semana."))
                setCfg({ ...cfg, internato: null }); } }, "Desligar o internato"),
        React.createElement("div", { style: { marginTop: 14, borderTop: `1px solid ${C.line}`, paddingTop: 12 } },
            React.createElement("div", { style: { fontSize: 13 } }, "Perfis de carga (minutos de estudo por dia)"),
            React.createElement("div", { style: nota(4) }, "Valores iniciais para calibrar com o uso. Plant\u00F5es por semana: quantos o app sup\u00F5e enquanto a escala do m\u00EAs n\u00E3o sai."),
            Object.entries(perfis).map(([k, p]) => (React.createElement("div", { key: k, style: { marginTop: 8 } },
                React.createElement("button", { onClick: () => setPerfilAberto(perfilAberto === k ? "" : k), style: { border: "none", background: "none", padding: 0,
                        cursor: "pointer", color: C.acento, fontSize: 13, fontFamily: SANS, textAlign: "left" } },
                    p.nome,
                    ": ",
                    p.util,
                    " min no dia comum \u00B7 ",
                    p.plantao,
                    " no plant\u00E3o \u00B7 ",
                    p.pos,
                    " no p\u00F3s \u00B7 ",
                    p.folga,
                    " na folga"),
                perfilAberto === k && React.createElement("div", { style: { display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 6, marginTop: 6 } }, [["util", "Dia comum"], ["plantao", "Plantão"], ["pos", "Pós-plantão"], ["folga", "Folga e fim de semana"], ["plantoesSemana", "Plantões/semana"]].map(([c, r]) => (React.createElement("label", { key: c, style: { fontSize: 12, color: C.ink2 } },
                    r,
                    React.createElement("input", { inputMode: "numeric", style: pequeno, value: p[c], onChange: (e) => {
                            const v = Math.max(0, Number(e.target.value.replace(/\D/g, "")) || 0);
                            salvar({ perfis: { ...(it.perfis || {}), [k]: { ...((it.perfis || {})[k] || {}), [c]: v } } });
                        } }))))))))),
        React.createElement("div", { style: { marginTop: 14, borderTop: `1px solid ${C.line}`, paddingTop: 12 } },
            React.createElement(Faixa, { cfg: cfg, setCfg: setCfg, chave: "minPorPonto", min: "10", max: "30", passo: "1" }),
            React.createElement("div", { style: { fontSize: 13, marginTop: 6 } },
                "1 ponto = ",
                cfg.minPorPonto,
                " minutos"),
            React.createElement("div", { style: nota(4) },
                "Aula ",
                5 * cfg.minPorPonto,
                " min \u00B7 b\u00F4nus ",
                3 * cfg.minPorPonto,
                " \u00B7 quest\u00F5es ",
                2 * cfg.minPorPonto,
                " \u00B7 revis\u00E3o ",
                cfg.minPorPonto,
                "."))));
}
function Dados({ estado, aplicarEstado, setCfg, setBlocos, setAdiados, plano, hoje, sync, lerAnki, ankiMsg, locAnki, setLocAnki, trocarCurso, roteiros = null }) {
    const { cfg, blocos, bonus, registro, adiados, excluidos, anki, bonusAdiado, escala, questoes, curso } = estado;
    const [saida, setSaida] = useState("");
    const [nome, setNome] = useState("");
    const [texto, setTexto] = useState("");
    const [msg, setMsg] = useState("");
    const exportar = (tipo) => {
        let out = "", n = "";
        if (tipo === "backup") {
            n = "estudos-backup.json";
            out = JSON.stringify({ versao: 9, exportadoEm: hoje, cfg, blocos, bonus, registro, adiados, excluidos, anki, bonusAdiado, escala, questoes, curso }, null, 2);
        }
        else if (tipo === "historico") {
            n = "cumprimento-semanal.csv";
            const l = ["semana_iniciada_em;itens_planejados;itens_cumpridos;pontos_planejados;pontos_cumpridos;meta_inicial_pontos"];
            Object.keys(registro).sort().forEach((k) => {
                const r = registro[k];
                const tp = r.planejados.reduce((a, p) => a + (p.peso || 0), 0);
                const fp = r.planejados.filter((p) => r.feitos.includes(p.id)).reduce((a, p) => a + (p.peso || 0), 0);
                l.push([k, r.planejados.length, r.feitos.length, tp, fp, r.meta0 ?? ""].join(";"));
            });
            out = l.join("\n");
        }
        else if (tipo === "questoes") {
            n = "questoes.csv";
            const l = ["data;tema;etapa;banca;feitas;acertos;percentual"];
            Object.values(questoes || {}).sort((a, b) => String(a.em).localeCompare(String(b.em))).forEach((r) => l.push([r.em, String(r.tema || "").replace(/;/g, ","), r.etapa || "", r.banca || "", r.feitas, r.acertos, pctAcerto(r)].join(";")));
            out = l.join("\n");
        }
        else {
            n = "plano-semanal.csv";
            const l = ["semana_de;capacidade;tipo;etapa;semana_curso;tema;pontos;adiada_vezes"];
            plano.semanas.forEach((s) => s.itens.forEach((i) => l.push([s.seg, s.cap, i.tipo, i.rotulo, i.semana, i.tema.replace(/;/g, ","), i.peso, i.adiado || 0].join(";"))));
            out = l.join("\n");
        }
        setSaida(out);
        setNome(n);
        setMsg("");
        baixar(n, out);
    };
    return (React.createElement("div", null,
        React.createElement("div", { style: { ...nota(14), marginBottom: 4 } }, "Toque numa se\u00E7\u00E3o para abrir."),
        React.createElement(Grupo, { titulo: "Sincroniza\u00E7\u00E3o", resumo: (ROTULO_SYNC[sync && sync.status] || ROTULO_SYNC.local)[0] + (sync && sync.user && sync.user.email ? ` · ${sync.user.email}` : "") },
            React.createElement(PainelSync, { sync: sync })),
        React.createElement(Grupo, { titulo: "Vers\u00E3o e atualiza\u00E7\u00F5es", resumo: `Versão ${APP_VERSION}` },
            React.createElement(PainelVersao, null)),
        React.createElement(Grupo, { titulo: "Curso e cronograma", resumo: nomeDoCurso(curso) },
            React.createElement(PainelCurso, { curso: curso, trocarCurso: trocarCurso, blocos: blocos })),
        React.createElement(Grupo, { titulo: "Internato", resumo: cfg.internato && (cfg.internato.blocos || []).length ? `${cfg.internato.blocos.length} blocos a partir de ${fmt(cfg.internato.inicio)}` : "não configurado" },
            React.createElement(PainelInternato, { cfg: cfg, setCfg: setCfg }),
            roteiros && React.createElement("div", { style: { fontSize: 12, color: C.ink2, marginTop: 10, lineHeight: 1.6 } },
                "Roteiros dos rod\u00EDzios (",
                roteiros.lista.length,
                "): ",
                roteiros.fonte === "rede" ? "arquivo do repositório" : roteiros.fonte === "guardado" ? "cópia guardada no aparelho" : "os que vieram com esta versão",
                roteiros.atualizadoEm ? `, atualizado em ${roteiros.atualizadoEm}` : "",
                roteiros.recebidoEm ? ` (recebido ${new Date(roteiros.recebidoEm).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })})` : "",
                ".",
                roteiros.erro && React.createElement("span", { style: { color: C.amber } },
                    " A \u00FAltima busca falhou (",
                    roteiros.erro,
                    "); segue valendo o que estava."),
                " ",
                "Chegam sem vers\u00E3o nova do app: ",
                roteiros.lista.map((r) => r.titulo || r.casa).join(", "),
                ".")),
        React.createElement(Grupo, { titulo: "Anki", resumo: cfgCartoes(cfg).ativo ? "flashcards do app em uso" : locAnki && locAnki.ativo ? "leitura ligada" : "leitura desligada" },
            React.createElement(PainelAnki, { cfg: cfg, setCfg: setCfg, blocos: blocos, lerAnki: lerAnki, ankiMsg: ankiMsg, locAnki: locAnki, setLocAnki: setLocAnki })),
        React.createElement(Secao, { titulo: cfg.internato ? "Capacidade fora do internato" : "Capacidade semanal", resumo: `${cfg.pontosSemana} pontos por semana` },
            React.createElement(Faixa, { cfg: cfg, setCfg: setCfg, chave: "pontosSemana", min: "10", max: "60", passo: "1" }),
            React.createElement("div", { style: { fontSize: 13, marginTop: 6 } },
                cfg.pontosSemana,
                " pontos por semana"),
            React.createElement("div", { style: { fontSize: 12, color: C.ink2, marginTop: 8, lineHeight: 1.6 } },
                "Aula 5 \u00B7 aula b\u00F4nus 3 \u00B7 quest\u00F5es 2 \u00B7 revis\u00E3o 1.",
                React.createElement("br", null),
                cfg.internato ? "Vale para os dias fora dos blocos do internato. Dentro deles, a meta sai dos minutos de cada dia."
                    : "Uma semana típica do curso custa cerca de 10 pontos só de aulas novas."),
            cfgCartoes(cfg).ativo && (React.createElement("div", { style: { fontSize: 12, color: C.ink2, marginTop: 8, lineHeight: 1.6 } },
                "Flashcards fora das revis\u00F5es do plano: ~",
                fmtMin(flashPorDia(cfg)),
                " por dia (m\u00E9dia prevista dos pr\u00F3ximos 7 dias, revista uma vez por semana). Saem do tempo de cada dia, na meta da semana e no plano do dia",
                cfg.internato ? ", também fora do internato" : "",
                ": os pontos por semana s\u00E3o o tempo total de estudo, com os flashcards dentro dele.",
                " ",
                React.createElement("button", { style: { border: "none", background: "none", padding: 0, cursor: "pointer", color: C.acento, fontSize: 12, fontFamily: SANS }, onClick: () => setCfg((c) => ({ ...c, cartoes: { ...cfgCartoes(c), flashSemana: null } })) }, "recalcular agora")))),
        React.createElement(Secao, { titulo: "Horizonte do planejamento", resumo: `carga cheia até ${fmt(cfg.fimPrimario)}` },
            React.createElement("label", { style: rotulo }, "\u00DAltima aula do curso"),
            React.createElement("input", { style: { ...CAMPO, marginTop: 5, marginBottom: 12 }, type: "date", value: cfg.fimCronograma, onChange: (e) => setCfg({ ...cfg, fimCronograma: e.target.value }) }),
            React.createElement("label", { style: rotulo }, "Fim do planejamento em carga cheia"),
            React.createElement("input", { style: { ...CAMPO, marginTop: 5, marginBottom: 12 }, type: "date", value: cfg.fimPrimario, onChange: (e) => setCfg({ ...cfg, fimPrimario: e.target.value }) }),
            React.createElement("label", { style: rotulo }, "Fim do per\u00EDodo de carga reduzida"),
            React.createElement("input", { style: { ...CAMPO, marginTop: 5 }, type: "date", value: cfg.fimReduzido, onChange: (e) => setCfg({ ...cfg, fimReduzido: e.target.value }) }),
            React.createElement("div", { style: { marginTop: 12 } },
                React.createElement(Faixa, { cfg: cfg, setCfg: setCfg, chave: "reducao", min: "0.33", max: "0.7", passo: "0.01" }),
                React.createElement("div", { style: { fontSize: 12.5, color: C.ink2, marginTop: 6, lineHeight: 1.5 } },
                    "Redu\u00E7\u00E3o de ",
                    Math.round(cfg.reducao * 100),
                    "% entre ",
                    fmt(cfg.fimPrimario),
                    " e ",
                    fmt(cfg.fimReduzido),
                    ":",
                    " ",
                    Math.round(cfg.pontosSemana * (1 - cfg.reducao)),
                    " pontos por semana. O m\u00EDnimo permitido \u00E9 33%."))),
        React.createElement(Secao, { titulo: "Redistribui\u00E7\u00E3o de metas", resumo: `em ${cfg.janelaRedistribuicao} semanas · até ${cfg.maxRevisoes} revisões e ${cfg.maxBonus} bônus` },
            React.createElement(Faixa, { cfg: cfg, setCfg: setCfg, chave: "janelaRedistribuicao", min: "1", max: "6", passo: "1" }),
            React.createElement("div", { style: { fontSize: 13, marginTop: 6 } },
                "Espalhar por ",
                cfg.janelaRedistribuicao,
                " semanas"),
            React.createElement("div", { style: { marginTop: 12 } },
                React.createElement(Faixa, { cfg: cfg, setCfg: setCfg, chave: "tetoAdiado", min: "0.1", max: "0.6", passo: "0.05" }),
                React.createElement("div", { style: { fontSize: 12.5, color: C.ink2, marginTop: 6, lineHeight: 1.5 } },
                    "Teto de ",
                    Math.round(cfg.tetoAdiado * 100),
                    "% da semana (",
                    Math.round(cfg.pontosSemana * cfg.tetoAdiado),
                    " pontos) para metas adiadas.")),
            React.createElement("div", { style: { marginTop: 14, borderTop: `1px solid ${C.line}`, paddingTop: 12 } },
                React.createElement(Faixa, { cfg: cfg, setCfg: setCfg, chave: "maxRevisoes", min: "2", max: "12", passo: "1" }),
                React.createElement("div", { style: { fontSize: 12.5, color: C.ink2, marginTop: 6 } },
                    "M\u00E1ximo de ",
                    cfg.maxRevisoes,
                    " revis\u00F5es por semana"),
                React.createElement(Faixa, { cfg: cfg, setCfg: setCfg, chave: "maxBonus", min: "1", max: "8", passo: "1", mt: 12 }),
                React.createElement("div", { style: { fontSize: 12.5, color: C.ink2, marginTop: 6, lineHeight: 1.5 } },
                    "M\u00E1ximo de ",
                    cfg.maxBonus,
                    " aulas b\u00F4nus por semana. Os tetos valem al\u00E9m do limite de pontos e s\u00E3o reduzidos proporcionalmente nas semanas de carga menor.")),
            React.createElement("button", { style: { ...BOTAO2, marginTop: 14, width: "100%", color: C.red, borderColor: C.red }, onClick: () => { setAdiados({}); setMsg("Contador de adiamentos zerado."); } }, "Zerar contador de adiamentos")),
        React.createElement(Secao, { titulo: "Aulas b\u00F4nus", resumo: cfg.incluirBaixaPrioridade ? "com as de baixa prioridade" : "só as prioritárias" },
            React.createElement(Faixa, { cfg: cfg, setCfg: setCfg, chave: "semanasAdiamentoBonus", min: "1", max: "12", passo: "1", cor: C.star }),
            React.createElement("div", { style: { fontSize: 13, marginTop: 6 } },
                "B\u00F4nus trocada volta \u00E0 fila depois de ",
                cfg.semanasAdiamentoBonus,
                " semanas"),
            React.createElement("div", { style: nota(7) }, "No come\u00E7o de cada semana o app pergunta se voc\u00EA quer trocar as b\u00F4nus sugeridas. As trocadas saem da semana e entram outras do mesmo n\u00EDvel de estrelas, enquanto houver."),
            React.createElement("div", { style: { marginTop: 14, borderTop: `1px solid ${C.line}`, paddingTop: 12 } },
                React.createElement(Opcao, { marcada: cfg.incluirBaixaPrioridade, aoMudar: (v) => setCfg({ ...cfg, incluirBaixaPrioridade: v }), cor: C.card }, "Incluir b\u00F4nus de at\u00E9 uma estrela na agenda"),
                React.createElement("div", { style: { fontSize: 12, color: C.ink2, marginTop: 10, lineHeight: 1.55 } }, "Ligado, entram no fim da fila. Desligado, ficam dispon\u00EDveis s\u00F3 na aba B\u00F4nus."))),
        React.createElement(Secao, { titulo: "Exportar e restaurar", resumo: "backup, plano, hist\u00F3rico e quest\u00F5es" },
            React.createElement("div", { style: { display: "flex", gap: 7, flexWrap: "wrap" } },
                React.createElement("button", { style: BOTAO, onClick: () => exportar("backup") }, "Backup completo"),
                React.createElement("button", { style: BOTAO2, onClick: () => exportar("plano") }, "Plano semanal"),
                React.createElement("button", { style: BOTAO2, onClick: () => exportar("historico") }, "Hist\u00F3rico"),
                React.createElement("button", { style: BOTAO2, onClick: () => exportar("questoes") }, "Quest\u00F5es")),
            saida && (React.createElement("div", { style: { marginTop: 11 } },
                React.createElement("div", { style: { display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 } },
                    React.createElement("span", { style: { fontSize: 12, color: C.ink2 } }, nome),
                    React.createElement("button", { style: { ...BOTAO2, padding: "6px 12px", fontSize: 12.5 }, onClick: async () => { try {
                            await navigator.clipboard.writeText(saida);
                            setMsg("Copiado.");
                        }
                        catch {
                            setMsg("Selecione e copie.");
                        } } }, "Copiar")),
                React.createElement("textarea", { readOnly: true, rows: 6, value: saida, onClick: (e) => e.target.select(), style: { ...CAMPO, fontFamily: "monospace", fontSize: 11.5 } }))),
            React.createElement("textarea", { rows: 3, style: { ...CAMPO, marginTop: 11, fontFamily: "monospace", fontSize: 12.5 }, placeholder: "Cole o JSON do backup", value: texto, onChange: (e) => setTexto(e.target.value) }),
            React.createElement("button", { style: { ...BOTAO2, marginTop: 8, width: "100%" }, onClick: () => {
                    try {
                        const d = JSON.parse(texto);
                        if (!d.blocos)
                            throw new Error();
                        const cur = lerCurso(d.curso);
                        aplicarEstado({ cfg: { ...DEFAULT_CFG, ...(d.cfg || {}) }, blocos: d.blocos, bonus: d.bonus || seedBonus(bonusDe(cur), prefixoDe(cur)),
                            registro: d.registro || {}, adiados: d.adiados || {}, excluidos: d.excluidos || {}, anki: d.anki, bonusAdiado: d.bonusAdiado,
                            escala: d.escala || {}, questoes: d.questoes || {}, curso: cur });
                        setMsg("Backup restaurado.");
                        setTexto("");
                    }
                    catch {
                        setMsg("JSON inválido.");
                    }
                } }, "Restaurar backup"),
            msg && React.createElement("div", { style: { fontSize: 12.5, color: C.acento, marginTop: 9 } }, msg)),
        React.createElement(Secao, { titulo: "Semana atual e prova", resumo: `semana ${cfg.semanaAtual} · ${cfg.nomeProva} em ${fmt(cfg.dataProva)}` },
            React.createElement("input", { style: CAMPO, type: "number", min: "1", max: ORDEM_SEMANAS[ORDEM_SEMANAS.length - 1] || 46, value: cfg.semanaAtual, onChange: (e) => setCfg({ ...cfg, semanaAtual: Number(e.target.value) || 1, semanaBaseSeg: sabado(hoje) }) }),
            React.createElement("div", { style: nota(7) }, "A semana avan\u00E7a sozinha todo s\u00E1bado. Ajuste aqui s\u00F3 se o curso pausar ou se voc\u00EA quiser pular."),
            React.createElement("button", { style: { ...BOTAO2, marginTop: 9, width: "100%" }, onClick: () => { setBlocos(seed(cfg, hoje)); setMsg("Estado recalculado."); } }, "Recalcular estado das semanas"),
            React.createElement("input", { style: { ...CAMPO, marginTop: 13 }, value: cfg.nomeProva, onChange: (e) => setCfg({ ...cfg, nomeProva: e.target.value }) }),
            React.createElement("input", { style: { ...CAMPO, marginTop: 8 }, type: "date", value: cfg.dataProva, onChange: (e) => setCfg({ ...cfg, dataProva: e.target.value, provisorio: false }) }),
            cfg.provisorio && React.createElement("div", { style: { fontSize: 12.5, color: C.amber, marginTop: 8, lineHeight: 1.45 } }, "Data provis\u00F3ria at\u00E9 o edital. No ciclo de 2026, a Unifesp foi em 29/11 e a USP-SP em 06/12."))));
}
/* ---------- peças de interface reaproveitadas ---------- */
const CARTAO = { background: C.surface, padding: 14, marginBottom: 12, borderRadius: 12 };
const CAMPO = { width: "100%", padding: "9px 11px", border: `1px solid ${C.line}`, fontSize: 15, fontFamily: SANS,
    background: C.noite, color: C.ink, colorScheme: "dark", boxSizing: "border-box", borderRadius: 8 };
const BOTAO = { background: C.acento, color: C.noite, border: "none", padding: "10px 14px", fontSize: 13.5, cursor: "pointer",
    fontFamily: SANS, fontWeight: 600, borderRadius: 8 };
const BOTAO2 = { ...BOTAO, background: "transparent", color: C.acento, border: `1px solid ${C.acentoBorda}` };
const nota = (mt = 7, cor = C.ink2) => ({ fontSize: 12, color: cor, marginTop: mt, lineHeight: 1.5 });
// "i" que mostra ou esconde uma explicação fixa logo abaixo (3.0.1): quem já sabe como funciona não precisa lê-la toda vez.
// Área de toque de 44 px, com o desenho de 20 px.
function BotaoInfo({ aberto, alternar, rotulo = "Como funciona" }) {
    return (React.createElement("button", { onClick: alternar, "aria-expanded": aberto, "aria-label": rotulo, title: rotulo, style: { border: "none", background: "none", cursor: "pointer", width: 44, height: 44, margin: "-13px -12px -13px -8px", padding: 0,
            display: "inline-flex", alignItems: "center", justifyContent: "center", verticalAlign: "middle", flexShrink: 0 } },
        React.createElement("span", { "aria-hidden": "true", style: { width: 20, height: 20, boxSizing: "border-box", borderRadius: 10, border: `1.5px solid ${aberto ? C.acento : C.ink3}`,
                color: aberto ? C.acento : C.ink2, fontSize: 12, fontWeight: 700, fontFamily: SERIF, fontStyle: "italic",
                display: "flex", alignItems: "center", justifyContent: "center", lineHeight: 1 } }, "i")));
}
const rotulo = { fontSize: 12.5, color: C.ink2, display: "block" };
// seção da aba Dados: abre e fecha; lembra o que ficou aberto enquanto o app estiver aberto
const GRUPOS_ABERTOS = new Set();
function Grupo({ titulo, resumo, children }) {
    const [aberto, setAberto] = useState(() => GRUPOS_ABERTOS.has(titulo));
    const alternar = () => { if (aberto)
        GRUPOS_ABERTOS.delete(titulo);
    else
        GRUPOS_ABERTOS.add(titulo); setAberto(!aberto); };
    return (React.createElement("div", { style: { borderBottom: `1px solid ${C.line}` } },
        React.createElement("button", { "data-grupo": "", "aria-expanded": aberto, onClick: alternar, style: { width: "100%", display: "flex", alignItems: "center", gap: 10,
                justifyContent: "space-between", background: "none", border: "none", padding: "14px 2px", cursor: "pointer", color: C.ink, textAlign: "left", fontFamily: SANS } },
            React.createElement("span", { style: { minWidth: 0 } },
                React.createElement("span", { style: { fontFamily: SERIF, fontSize: 16, display: "block" } }, titulo),
                resumo && React.createElement("span", { style: { fontSize: 12, color: C.ink2, display: "block", marginTop: 2, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" } }, resumo)),
            React.createElement("span", { "aria-hidden": "true", style: { color: C.ink2, fontSize: 18, transform: aberto ? "rotate(90deg)" : "none", transition: "transform .15s" } }, "\u203A")),
        aberto && React.createElement("div", { style: { paddingBottom: 16 } }, children)));
}
const Secao = ({ titulo, resumo, children }) => React.createElement(Grupo, { titulo: titulo, resumo: resumo },
    React.createElement("div", { style: CARTAO }, children));
const Opcao = ({ marcada, aoMudar, cor = C.acento, children }) => (React.createElement("label", { style: { display: "flex", alignItems: "center", gap: 10, fontSize: 13, cursor: "pointer", minHeight: 44 } },
    React.createElement("input", { type: "checkbox", checked: marcada, onChange: (e) => aoMudar(e.target.checked), style: { accentColor: cor, width: 20, height: 20, flexShrink: 0, margin: 0 } }),
    children));
const Faixa = ({ cfg, setCfg, chave, min, max, passo = 1, cor = C.acento, mt }) => (React.createElement("input", { type: "range", min: min, max: max, step: passo, value: cfg[chave], style: { width: "100%", accentColor: cor, ...(mt ? { marginTop: mt } : {}) }, onChange: (e) => setCfg({ ...cfg, [chave]: Number(e.target.value) }) }));
const Aviso = ({ cor = C.amber, fundo = C.amberSoft, children }) => (React.createElement("div", { style: { background: fundo, borderLeft: `3px solid ${cor}`, padding: "11px 12px", fontSize: 12.5, lineHeight: 1.5, borderRadius: 8 } }, children));
/* ---------- primitivos ---------- */
const SecaoTitulo = ({ texto, cor }) => (React.createElement("h2", { style: { fontFamily: SERIF, fontSize: 16, fontWeight: 500, color: cor || C.ink, margin: "20px 0 10px", lineHeight: 1.3 } }, texto));
const Vazio = ({ texto }) => (React.createElement("div", { style: { background: C.surface, padding: "16px 14px", fontSize: 13.5, color: C.ink2, lineHeight: 1.5, borderRadius: 12 } }, texto));
/* ---------- montagem ---------- */
// Erro ao desenhar a tela: em vez de uma página em branco, avisa, mostra o erro e oferece recarregar ou baixar o
// backup do plano (os dados continuam no aparelho e na nuvem; nada é apagado aqui)
class Protecao extends React.Component {
    constructor(p) { super(p); this.state = { erro: null }; }
    static getDerivedStateFromError(erro) { return { erro }; }
    componentDidCatch(erro, info) { try {
        console.error(erro, info && info.componentStack);
    }
    catch { } }
    render() {
        const e = this.state.erro;
        if (!e)
            return this.props.children;
        const backup = () => baixar("estudos-backup-emergencia.json", lsGet(KEY) || "{}");
        return (React.createElement("div", { role: "alert", style: { fontFamily: SANS, background: C.base, color: C.ink, minHeight: "100vh", padding: "32px 18px" } },
            React.createElement("div", { style: { fontFamily: SERIF, fontSize: 22 } }, "Algo deu errado ao mostrar o app"),
            React.createElement("div", { style: { ...nota(8), fontSize: 13.5 } }, "Seus dados continuam guardados no aparelho e na nuvem. Recarregue; se o erro voltar, baixe o backup e mande a mensagem abaixo para o Claude."),
            React.createElement("pre", { style: { whiteSpace: "pre-wrap", fontSize: 12, color: C.red, background: C.noite, padding: 10, borderRadius: 8, marginTop: 12 } },
                String((e && e.message) || e),
                " \u00B7 vers\u00E3o ",
                APP_VERSION),
            React.createElement("div", { style: { display: "flex", gap: 8, marginTop: 14 } },
                React.createElement("button", { style: { ...BOTAO, flex: 1 }, onClick: () => location.reload() }, "Recarregar"),
                React.createElement("button", { style: { ...BOTAO2, flex: 1 }, onClick: backup }, "Baixar backup do plano"))));
    }
}
/* ============================================================
   FLASHCARDS NO APP
   Notas e cartões vivem no próprio app (IndexedDB no aparelho, Firestore na nuvem), com o
   agendamento do FSRS-6 (ts-fsrs, empacotado em fsrs.js). A coleção do Anki entra uma vez,
   com o estado de memória de cada cartão, e depois o Anki deixa de ser necessário.

   Sincronização sem conflito:
   - revisões: cada aparelho grava só os próprios documentos, um por dia ("aparelho_AAAA-MM-DD"),
     com as respostas daquele dia. O estado de um cartão é sempre o estado importado mais as
     revisões em ordem de horário: todos os aparelhos chegam ao mesmo resultado;
   - notas: 512 documentos ("lotes"), cada nota substituída inteira quando editada;
   - imagens: um documento por imagem, já comprimida (o limite do Firestore é 1 MiB por documento);
     as maiores são divididas em partes. Nada vai para o Cloud Storage (exigiria plano pago).
   ============================================================ */
const CARTOES_PADRAO = { ativo: false, novosPorDia: 20, retencao: 0.9, segundosPorCartao: 10 };
const cfgCartoes = (cfg) => ({ ...CARTOES_PADRAO, ...((cfg && cfg.cartoes) || {}) });
const ETAPAS = ["1m", "10m"], REETAPAS = ["10m"];
// o dia de estudo vira às 4 h de São Paulo, como no Anki (o Brasil não tem horário de verão desde 2019)
const VIRADA_HORA = 4, FUSO_SP = "-03:00";
// (fuso fixo de -3 h: o cálculo roda dezenas de milhares de vezes ao refazer o agendamento, e o Intl é lento)
const diaDeEstudo = (ms) => new Date(ms - (3 + VIRADA_HORA) * 3600e3).toISOString().slice(0, 10);
const inicioDoDia = (dia) => Date.parse(`${dia}T0${VIRADA_HORA}:00:00${FUSO_SP}`);
const fimDoDia = (ms) => inicioDoDia(addDays(diaDeEstudo(ms), 1));
const NOTAS_RESPOSTA = [[1, "Errei"], [2, "Difícil"], [3, "Bom"], [4, "Fácil"]];
// hash curto e estável (FNV-1a de 32 bits), para distribuir notas em lotes e nomear imagens na nuvem
function fnv(s) { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
} return h >>> 0; }
// conteúdo de frente e verso (o que o Claude manda num lote) → impressão curta, para saber se mudou. Compara o texto
// e as imagens, não a marcação: abrir e salvar no editor (que reescreve o HTML) não conta como edição.
const textoComparavel = (h) => String(h || "").replace(/<img[^>]*?(?:src|data-nome)=["']?([^"'>\s]+)[^>]*>/gi, " [img:$1] ")
    .replace(/<br\s*\/?>|<\/(div|p|li)>/gi, " ").replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/\s+/g, " ").trim();
const hashTexto = (frente, verso) => fnv(textoComparavel(frente) + "\x1f" + textoComparavel(verso)).toString(36);
const hashConteudo = (n) => hashTexto((n.campos || [])[0], (n.campos || [])[1]);
// base com todos os cartões da nota suspensos (ou não): ocultar um cartão avaliado como mal feito
function baseOculta(n, modelo, v) {
    const base = { ...(n.base || {}) };
    ordsDaNota(n, modelo).forEach((o) => { base[o] = { ...(base[o] || paraGravar(cartaoVazio(n.criadaEm || 0))), suspenso: !!v }; });
    return base;
}
// 512 lotes: com 20 mil notas, ~40 por documento, longe do limite de 1 MiB do Firestore mesmo com notas longas
const LOTES = 512;
const loteDaNota = (id) => "l" + String(fnv(String(id)) % LOTES).padStart(3, "0");
const idMidia = (nome) => "m" + fnv(nome).toString(36) + "_" + fnv(nome + "#").toString(36);
const novoId = (p) => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
/* ---------- armazenamento no aparelho (IndexedDB) ---------- */
const BancoCartoes = {
    _db: null,
    abrir() {
        if (!this._db)
            this._db = new Promise((ok, erro) => {
                const r = indexedDB.open("estudos-cartoes", 1);
                r.onupgradeneeded = () => ["notas", "modelos", "revisoes", "midia", "meta", "estados"]
                    .forEach((s) => { if (!r.result.objectStoreNames.contains(s))
                    r.result.createObjectStore(s); });
                r.onsuccess = () => ok(r.result);
                r.onerror = () => erro(r.error);
            }).catch((e) => { this._db = null; throw e; });
        return this._db;
    },
    async todos(loja) {
        const db = await this.abrir();
        return new Promise((ok, erro) => {
            const st = db.transaction(loja).objectStore(loja), out = [];
            const r = st.openCursor();
            r.onsuccess = () => { const c = r.result; if (c) {
                out.push([c.key, c.value]);
                c.continue();
            }
            else
                ok(out); };
            r.onerror = () => erro(r.error);
        });
    },
    async chaves(loja) {
        const db = await this.abrir();
        return new Promise((ok, erro) => {
            const r = db.transaction(loja).objectStore(loja).getAllKeys();
            r.onsuccess = () => ok(r.result);
            r.onerror = () => erro(r.error);
        });
    },
    async ler(loja, k) {
        const db = await this.abrir();
        return new Promise((ok, erro) => {
            const r = db.transaction(loja).objectStore(loja).get(k);
            r.onsuccess = () => ok(r.result);
            r.onerror = () => erro(r.error);
        });
    },
    // pares [[chave, valor]]; valor undefined apaga
    async gravar(loja, pares) {
        if (!pares.length)
            return;
        const db = await this.abrir();
        return new Promise((ok, erro) => {
            const t = db.transaction(loja, "readwrite"), st = t.objectStore(loja);
            pares.forEach(([k, v]) => (v === undefined ? st.delete(k) : st.put(v, k)));
            t.oncomplete = () => ok();
            t.onerror = () => erro(t.error);
            t.onabort = () => erro(t.error);
        });
    },
};
/* ---------- agendamento (FSRS-6) ---------- */
const agendadores = new Map();
function agendador(retencao, maxIntervalo, variacao = false) {
    const k = retencao + "|" + maxIntervalo + "|" + variacao;
    if (!agendadores.has(k))
        agendadores.set(k, FSRSLIB.fsrs(FSRSLIB.generatorParameters({
            request_retention: retencao, maximum_interval: maxIntervalo, enable_fuzz: variacao, enable_short_term: true,
            learning_steps: ETAPAS, relearning_steps: REETAPAS
        })));
    return agendadores.get(k);
}
// intervalo máximo: a próxima revisão não passa da data da prova (enquanto ela estiver a mais de uma semana)
const maxIntervaloAte = (ms, dataProva) => {
    const d = dataProva ? diffDays(diaDeEstudo(ms), dataProva) : 0;
    return d >= 7 ? d : 36500;
};
// dia de estudo como número (dias desde 1970) e de volta: contas rápidas no sorteio da data
const numDia = (ms) => Math.floor((ms - (3 + VIRADA_HORA) * 3600e3) / 86400e3);
const numDeData = (d) => Math.floor(Date.parse(d + "T00:00:00Z") / 86400e3);
const dataDeNum = (n) => new Date(n * 86400e3).toISOString().slice(0, 10);
// variação do intervalo, como a do Anki: ±15% de 3 a 7 dias, ±10% até 20, ±5% acima
const faixaVariacao = (ivl) => (ivl < 2.5 ? 0 : ivl < 7 ? 0.15 : ivl < 20 ? 0.1 : 0.05);
// Variação e dias leves: a revisão cai num dia da faixa sorteado com peso igual ao tempo de estudo do dia (pela
// escala e pelo bloco do internato). Dias de plantão recebem poucas revisões, "sem estudo" nenhuma, e a carga se
// espalha como a variação do Anki. O sorteio vem do cartão e do horário da resposta: o mesmo histórico dá a mesma
// data em qualquer aparelho.
function ajustarDiaLeve(c, ts, ctx, id) {
    if (!ctx || !ctx.cfg || c.state !== FSRSLIB.State.Review)
        return c;
    const f = faixaVariacao(c.scheduled_days);
    if (!f)
        return c;
    const dia = numDia(c.due.getTime()), delta = Math.max(1, Math.round(c.scheduled_days * f)), amanha = numDia(ts) + 1;
    const teto = ctx.cfg.dataProva && maxIntervaloAte(ts, ctx.cfg.dataProva) < 36500 ? numDeData(ctx.cfg.dataProva) : Infinity;
    const cap = (n) => { let v = ctx.capMemo.get(n); if (v === undefined) {
        v = Math.max(0, infoDia(dataDeNum(n), ctx.cfg, ctx.escala, ctx.blocosInt).min);
        ctx.capMemo.set(n, v);
    } return v; };
    let total = 0;
    const ini = Math.max(dia - delta, amanha), fim = Math.min(dia + delta, teto);
    ctx.janela = [ini, fim]; // dias consultados: uma mudança na escala só refaz os cartões que olharam para eles
    for (let n = ini; n <= fim; n++)
        total += cap(n);
    if (!total)
        return c;
    let r = (fnv(String(id) + ":" + ts) / 4294967296) * total, alvo = fim;
    for (let n = ini; n <= fim; n++) {
        const w = cap(n);
        if (r < w) {
            alvo = n;
            break;
        }
        r -= w;
    }
    const k = alvo - dia;
    if (!k)
        return c;
    return { ...c, due: new Date(c.due.getTime() + k * 86400e3), scheduled_days: c.scheduled_days + k };
}
function aplicarResposta(card, ts, nota, ctx, id = "") {
    const c0 = card.due instanceof Date ? card : { ...card, due: new Date(card.due), last_review: card.last_review ? new Date(card.last_review) : undefined };
    const cc = cfgCartoes(ctx && ctx.cfg);
    const r = agendador(cc.retencao, maxIntervaloAte(ts, ctx && ctx.cfg && ctx.cfg.dataProva), false).next(c0, new Date(ts), nota);
    return ajustarDiaLeve(r.card, ts, ctx, id);
}
// Ordem dos cartões novos (pedido do Renato, 16/12/2026): primeiro os baralhos da aula assistida mais recente; depois
// os das outras aulas assistidas nos últimos 14 dias, da mais recente para a mais antiga (mesma data: ordem do curso);
// depois a ordem do curso (posição mandada pelo lote). Baralho ligado a duas aulas recentes fica com o melhor posto.
function postoDosBaralhos(blocos, mapa, dia, janelaDias = 14) {
    const recentes = (blocos || []).map((b, i) => [b, i])
        .filter(([b]) => b && b.etapa >= 1 && b.dataAula && b.dataAula <= dia && diffDays(b.dataAula, dia) <= janelaDias)
        .sort((x, y) => (x[0].dataAula < y[0].dataAula ? 1 : x[0].dataAula > y[0].dataAula ? -1 : 0) || x[1] - y[1]);
    const posto = new Map();
    recentes.forEach(([b], r) => ((mapa || {})[b.id] || []).forEach((d) => { if (!posto.has(d))
        posto.set(d, r); }));
    return posto;
}
function ordenarNovos(novos, posto = new Map()) {
    const R = (c) => (posto.has(c.nota.baralho) ? posto.get(c.nota.baralho) : 1e9);
    return novos.sort((a, b) => R(a) - R(b) || (a.nota.posicao ?? 0) - (b.nota.posicao ?? 0)
        || (a.nota.criadaEm || 0) - (b.nota.criadaEm || 0) || a.ord - b.ord);
}
const cartaoVazio = (ms) => FSRSLIB.createEmptyCard(new Date(ms));
// estado gravado (datas como número) <-> cartão do ts-fsrs
const paraGravar = (c) => ({ ...c, due: c.due.getTime(), last_review: c.last_review ? c.last_review.getTime() : null });
const doGravado = (g) => ({ ...g, due: new Date(g.due), last_review: g.last_review ? new Date(g.last_review) : undefined });
// estado guardado de um cartão (núcleo + último passo, com a chave da configuração em que foi calculado)
const nucleoParaGravar = (n) => ({ ...n, antes: paraGravar(n.antes), fim: n.fim ? { ...n.fim, card: paraGravar(n.fim.card) } : null });
const nucleoDoGravado = (v) => ({ ...v, antes: doGravado(v.antes), fim: v.fim && v.fim.card ? { ...v.fim, card: doGravado(v.fim.card) } : null });
/* ---------- exibição: modelos, omissão de palavras e oclusão de imagem ---------- */
const MODELOS_APP = {
    m_basico: { id: "m_basico", nome: "Básico", tipo: 0, campos: ["Frente", "Verso"],
        modelos: [{ nome: "Cartão 1", frente: "{{Frente}}", verso: "{{FrontSide}}<hr id=answer>{{Verso}}" }], css: "" },
    m_invertido: { id: "m_invertido", nome: "Básico e invertido", tipo: 0, campos: ["Frente", "Verso"],
        modelos: [{ nome: "Cartão 1", frente: "{{Frente}}", verso: "{{FrontSide}}<hr id=answer>{{Verso}}" },
            { nome: "Cartão 2", frente: "{{Verso}}", verso: "{{FrontSide}}<hr id=answer>{{Frente}}" }], css: "" },
    m_omissao: { id: "m_omissao", nome: "Omissão de palavras", tipo: 1, campos: ["Texto", "Extra"],
        modelos: [{ nome: "Omissão", frente: "{{cloze:Texto}}", verso: "{{cloze:Texto}}<br>{{Extra}}" }], css: "" },
    // cartões dos lotes do Claude: "Minhas anotações" é do usuário e nunca é trocado ao reimportar o lote
    m_claude: { id: "m_claude", nome: "Cartão do Claude", tipo: 0, campos: ["Frente", "Verso", "Minhas anotações"],
        modelos: [{ nome: "Cartão 1", frente: "{{Frente}}", verso: "{{FrontSide}}<hr id=answer>{{Verso}}{{#Minhas anotações}}"
                    + "<div class=anotacoes><div class=anotacoes-titulo>Minhas anotações</div>{{Minhas anotações}}</div>{{/Minhas anotações}}" }], css: "" },
};
// limpeza por texto (reserva para quando não há DOMParser; no navegador vale prepararHtml): os atributos só são
// procurados dentro das tags, para não apagar texto comum como "onda = 3"
const limparHtml = (h) => String(h || "")
    .replace(/<script[\s\S]*?<\/script>/gi, "").replace(/<(iframe|object|embed)[\s\S]*?>/gi, "")
    .replace(/<[a-z][^>]*>/gi, (tag) => tag.replace(/\son\w+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/(href|src)\s*=\s*(["']?)\s*javascript:[^"'\s>]*\2/gi, ""))
    .replace(/\[sound:[^\]]*\]/g, "");
const decod = (s) => { try {
    return decodeURIComponent(s);
}
catch {
    return s;
} };
const entidades = (s) => String(s).replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">");
// Limpeza pelo próprio navegador (DOMParser, sem executar nada): tira scripts, quadros, formulários, atributos on* e
// endereços javascript:. Baralhos baixados da internet podem trazer scripts nos modelos; aqui eles não rodam.
// As imagens saem sem src (o nome do arquivo vai para data-nome), para não pedir o arquivo ao servidor do app.
const SVG_PROIBIDOS = new Set(["animate", "animatemotion", "animatetransform", "set", "discard", "handler", "listener", "foreignobject"]);
function prepararHtml(html) {
    if (typeof DOMParser === "undefined")
        return limparHtml(html);
    const doc = new DOMParser().parseFromString("<!doctype html><body>" + String(html || "") + "</body>", "text/html");
    doc.body.querySelectorAll("script,iframe,frame,frameset,object,embed,base,meta,link,form,input,button,textarea,select,noscript,template")
        .forEach((e) => e.remove());
    doc.body.querySelectorAll("*").forEach((e) => {
        // animações do SVG podem trocar o href de um link para javascript: sem que o atributo apareça na marcação
        if (SVG_PROIBIDOS.has(e.localName.toLowerCase())) {
            e.remove();
            return;
        }
        [...e.attributes].forEach((a) => {
            const n = a.name.toLowerCase(), v = a.value.replace(/[\u0000-\u0020]/g, "").toLowerCase();
            if (n.startsWith("on") || n === "srcdoc" || n === "srcset" || (/^(javascript|vbscript|data:text)/.test(v) && /(href|src|action|background|poster|data)$/.test(n)))
                e.removeAttribute(a.name);
        });
        // <use> só para desenhos da própria imagem (#id), nunca para arquivos de fora
        if (e.localName.toLowerCase() === "use")
            ["href", "xlink:href"].forEach((a) => { if (!String(e.getAttribute(a) || "#").startsWith("#"))
                e.removeAttribute(a); });
        if (e.tagName === "IMG" && e.hasAttribute("src")) {
            e.setAttribute("data-nome", e.getAttribute("src"));
            e.removeAttribute("src");
        }
        if (e.tagName === "A") {
            e.setAttribute("target", "_blank");
            e.setAttribute("rel", "noopener noreferrer");
        }
    });
    return doc.body.innerHTML;
}
const semHtml = (h) => String(h || "").replace(/<br\s*\/?>/gi, " ").replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/\s+/g, " ").trim();
// campo vazio como o Anki entende: só espaços, <br> e <div> (uma imagem sozinha conta como conteúdo)
const campoVazio = (h) => !String(h || "").replace(/<\/?(br|div)\s*\/?>|&nbsp;|\s/gi, "");
const tem = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const RX_OMISSAO = /\{\{c(\d+)::([\s\S]*?)(?:::([^}]*?))?\}\}/g;
// números das omissões de um texto ({{c1::...}}, {{c2::...}})
const numerosOmissao = (t) => { const s = new Set(); String(t || "").replace(RX_OMISSAO, (_, n) => { s.add(Number(n)); return ""; }); return [...s].sort((a, b) => a - b); };
function renderOmissao(t, alvo, lado) {
    return String(t || "").replace(RX_OMISSAO, (_, n, txt, dica) => Number(n) !== alvo ? txt
        : lado === "frente" ? `<span class="cloze">[${dica ? dica : "…"}]</span>` : `<span class="cloze">${txt}</span>`);
}
// {{Campo}}, {{#Campo}}…{{/Campo}}, {{^Campo}}…{{/Campo}}, filtros (cloze:, text:, hint:, type:) e {{FrontSide}}
function preencherModelo(tmpl, campos, extras, alvo, lado) {
    let t = String(tmpl || "");
    for (let i = 0; i < 20; i++) { // seções (inclusive aninhadas), de dentro para fora
        const antes = t;
        t = t.replace(/\{\{([#^])\s*([^}]+?)\s*\}\}((?:(?!\{\{[#^])[\s\S])*?)\{\{\/\s*\2\s*\}\}/g, (_, tipo, nome, dentro) => {
            const v = tem(campos, nome) ? campos[nome] : tem(extras, nome) ? String(extras[nome] || "") : "";
            return (tipo === "#") === !campoVazio(v) ? dentro : "";
        });
        if (t === antes)
            break;
    }
    return t.replace(/\{\{\s*([^}#^/][^}]*?)\s*\}\}/g, (_, expr) => {
        const partes = expr.split(":").map((x) => x.trim()), nome = partes.pop(), filtros = partes;
        let v = tem(extras, nome) ? extras[nome] : tem(campos, nome) ? campos[nome] : "";
        if (filtros.includes("type"))
            return "";
        if (filtros.includes("cloze"))
            v = renderOmissao(v, alvo, lado);
        if (filtros.includes("text"))
            v = semHtml(v);
        if (filtros.includes("hint") && !campoVazio(v))
            v = `<details><summary>Dica</summary>${v}</details>`;
        return v == null ? "" : String(v);
    });
}
// oclusão de imagem do Anki: {{c1::image-occlusion:rect:left=.1:top=.2:width=.3:height=.1:oi=1}}
function formasOclusao(t) {
    const out = [];
    String(t || "").replace(/\{\{c(\d+)::image-occlusion:([a-z]+)((?::[^:}]+)*)\}\}/gi, (_, n, forma, resto) => {
        const p = {};
        resto.split(":").filter(Boolean).forEach((kv) => { const i = kv.indexOf("="); if (i > 0)
            p[kv.slice(0, i)] = kv.slice(i + 1); });
        out.push({ n: Number(n), forma: forma.toLowerCase(), p });
        return "";
    });
    return out;
}
const ehOclusao = (modelo) => !!modelo && modelo.modelos.some((m) => /image-occlusion/.test(m.frente + m.verso));
// cartões (ords) que uma nota gera
// Omissão: um cartão por número presente no texto (apagar o {{c2::}} apaga o cartão 2). Normal: os modelos com
// frente não vazia, mais os que vieram do Anki (o Anki mantém o cartão mesmo que a frente fique vazia).
function ordsDaNota(nota, modelo) {
    if (!modelo)
        return [];
    const base = nota.base ? Object.keys(nota.base).map(Number) : [];
    if (modelo.tipo === 1) {
        const nums = new Set();
        nota.campos.forEach((c) => { numerosOmissao(c).forEach((n) => nums.add(n)); formasOclusao(c).forEach((f) => nums.add(f.n)); });
        const l = [...nums].map((n) => n - 1);
        return (l.length ? l : base).sort((a, b) => a - b);
    }
    const campos = Object.fromEntries(modelo.campos.map((n, k) => [n, nota.campos[k] || ""]));
    const calc = modelo.modelos.map((m, i) => i).filter((i) => {
        if (base.includes(i))
            return false;
        return !campoVazio(semHtml(preencherModelo(modelo.modelos[i].frente, campos, {}, 1, "frente").replace(/<img/gi, "x<img")));
    });
    return [...base.filter((o) => o < modelo.modelos.length), ...calc].sort((a, b) => a - b);
}
// html (ou oclusão) de um lado do cartão
function renderCartao(nota, modelo, ord, lado) {
    if (!modelo)
        return { html: nota.campos.join("<br>") };
    const campos = Object.fromEntries(modelo.campos.map((n, k) => [n, nota.campos[k] || ""]));
    const partes = String(nota.baralho || "").split("::");
    const extras = { Tags: (nota.tags || []).join(" "), Deck: nota.baralho || "", Subdeck: partes[partes.length - 1] || "",
        Card: (modelo.modelos[modelo.tipo === 1 ? 0 : ord] || {}).nome || "", Type: modelo.nome };
    const alvo = ord + 1, m = modelo.modelos[modelo.tipo === 1 ? 0 : ord] || modelo.modelos[0];
    if (ehOclusao(modelo)) {
        const formas = nota.campos.flatMap(formasOclusao);
        const imgCampo = nota.campos.find((c) => /<img/i.test(c)) || "";
        const src = (imgCampo.match(/src=["']?([^"'>\s]+)/i) || [])[1] || "";
        const textos = modelo.campos.map((n, k) => [n, nota.campos[k]]).filter(([, v]) => v && !/<img|image-occlusion/i.test(v));
        return { oclusao: { src: decod(src), formas, alvo, lado }, html: lado === "verso" ? textos.map(([, v]) => v).join("<br>") : textos.slice(0, 1).map(([, v]) => v).join("") };
    }
    const frente = limparHtml(preencherModelo(m.frente, campos, extras, alvo, "frente"));
    if (lado === "frente")
        return { html: frente };
    return { html: limparHtml(preencherModelo(m.verso, campos, { ...extras, FrontSide: frente }, alvo, "verso")) };
}
const imagensDoHtml = (h) => { const out = []; String(h || "").replace(/<img[^>]*?\ssrc=["']?([^"'>\s]+)/gi, (_, s) => { out.push(decod(entidades(s))); return ""; }); return out; };
const fmtTam = (b) => (b >= 1048576 ? `${(b / 1048576).toFixed(1).replace(".", ",")} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);
/* ---------- imagens: compressão no aparelho ---------- */
const dadosMoveis = () => { const c = typeof navigator !== "undefined" && navigator.connection; return !!(c && (c.saveData || c.type === "cellular")); };
// tipo pela assinatura do arquivo (a extensão do nome nem sempre confere)
const tipoImagem = (b, nome) => b[0] === 0x89 ? "image/png" : b[0] === 0xff ? "image/jpeg" : b[0] === 0x47 && b[1] === 0x49 ? "image/gif"
    : b[8] === 0x57 && b[9] === 0x45 ? "image/webp" : tipoPeloNome(nome);
const TIPOS_IMG = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", gif: "image/gif", webp: "image/webp", svg: "image/svg+xml", bmp: "image/bmp" };
const tipoPeloNome = (n) => TIPOS_IMG[String(n).split(".").pop().toLowerCase()] || "application/octet-stream";
async function comprimirImagem(blob) {
    const tipo = blob.type || "";
    if (/svg|gif/.test(tipo) && blob.size < 900e3)
        return blob;
    if (!/^image\//.test(tipo))
        return blob;
    let bmp;
    try {
        bmp = await createImageBitmap(blob);
    }
    catch {
        return blob;
    }
    const lado = Math.max(bmp.width, bmp.height), escala = Math.min(1, 1600 / lado);
    if (escala === 1 && blob.size < 300e3) {
        bmp.close && bmp.close();
        return blob;
    }
    const w = Math.max(1, Math.round(bmp.width * escala)), h = Math.max(1, Math.round(bmp.height * escala));
    const cv = document.createElement("canvas");
    cv.width = w;
    cv.height = h;
    cv.getContext("2d").drawImage(bmp, 0, 0, w, h);
    bmp.close && bmp.close();
    const out = await new Promise((ok) => cv.toBlob(ok, "image/webp", 0.82));
    return out && out.size < blob.size ? out : blob;
}
/* ---------- estado em memória ---------- */
const Cartoes = {
    pronto: false, versao: 0, ctx: null,
    notas: new Map(), modelos: new Map(), revisoes: new Map(), // revisoes: docId -> { revId: [cartaoId, ts, nota, ms] }
    porCartao: new Map(), estados: new Map(), nucleos: new Map(), urls: new Map(), _ouvintes: new Set(), _desfazer: [], _sujos: new Set(),
    on(fn) { this._ouvintes.add(fn); return () => this._ouvintes.delete(fn); },
    _emit() { this.versao++; this._em = Date.now(); this._ouvintes.forEach((f) => f(this.versao)); },
    vNotas: 0,
    _notasMudaram(avisar = true) { this.vNotas++; if (avisar)
        this._emit(); },
    aparelho: () => idAparelho(),
    // configuração que entra no agendamento (retenção, data da prova, internato e escala): mudou, recalcula tudo
    definirContexto(cfg, escala) {
        const cc = cfgCartoes(cfg), esc = escala || {};
        // (o tempo de estudo dos roteiros dos rodízios muda a capacidade dos dias: entra na chave)
        const assin = typeof ASSIN_ESTUDO === "string" && ASSIN_ESTUDO ? [ASSIN_ESTUDO] : [];
        const chaveCfg = estavel([cc.retencao, cfg.dataProva, cfg.internato, cfg.pontosSemana, cfg.minPorPonto, ...assin]);
        const c0 = this.ctx;
        if (c0 && c0.chaveCfg === chaveCfg) {
            c0.cfg = cfg;
            if (c0.escala === esc)
                return;
            // só a escala mudou (um dia marcado): refaz apenas os cartões cuja data foi sorteada entre os dias alterados
            const dias = new Set();
            new Set([...Object.keys(c0.escala), ...Object.keys(esc)]).forEach((k) => {
                if (c0.escala[k] === esc[k])
                    return;
                if (k.length === 7) {
                    const n0 = numDeData(k + "-01");
                    for (let i = 0; i < 31; i++)
                        if (dataDeNum(n0 + i).startsWith(k))
                            dias.add(n0 + i);
                }
                else {
                    const n = numDeData(k);
                    dias.add(n);
                    dias.add(n + 1);
                } // o dia seguinte a um plantão noturno é pós-plantão
            });
            c0.escala = esc;
            c0.chave = chaveCfg + estavel(esc);
            if (!dias.size)
                return;
            dias.forEach((n) => c0.capMemo.delete(n));
            this.estados.forEach((e, id) => { if (e.janela && [...dias].some((n) => n >= e.janela[0] && n <= e.janela[1]))
                this.estados.delete(id); });
            if (this.pronto)
                this._emit();
            return;
        }
        this.ctx = { cfg, escala: esc, blocosInt: blocosInternato(cfg), capMemo: new Map(), chaveCfg, chave: chaveCfg + estavel(esc) };
        this.estados = new Map();
        if (this.pronto)
            this._emit();
    },
    async iniciar() {
        if (this._iniciando)
            return this._iniciando;
        this._iniciando = (async () => {
            try {
                const [notas, modelos, revisoes, nucleos] = await Promise.all(["notas", "modelos", "revisoes", "estados"].map((l) => BancoCartoes.todos(l)));
                notas.forEach(([k, v]) => this.notas.set(k, v));
                modelos.forEach(([k, v]) => this.modelos.set(k, v));
                revisoes.forEach(([k, v]) => this.revisoes.set(k, v));
                nucleos.forEach(([k, v]) => { if (v && v.antes)
                    this.nucleos.set(k, nucleoDoGravado(v)); });
            }
            catch (e) {
                this.erro = "Armazenamento do aparelho indisponível: " + (e && e.message);
            }
            Object.values(MODELOS_APP).forEach((m) => { if (!this.modelos.has(m.id))
                this.modelos.set(m.id, m); });
            this._indexar();
            this.pronto = true;
            this._notasMudaram();
            CartoesSync.talvezLigar();
        })();
        return this._iniciando;
    },
    // revisões por cartão, em ordem de horário
    _indexar() {
        const p = new Map();
        this.revisoes.forEach((doc) => Object.entries(doc || {}).forEach(([rid, r]) => {
            if (!Array.isArray(r))
                return;
            const l = p.get(r[0]) || [];
            l.push([r[1], r[2], rid, r[3] || 0]);
            p.set(r[0], l);
        }));
        p.forEach((l) => l.sort((a, b) => a[0] - b[0] || (a[2] < b[2] ? -1 : 1)));
        this.porCartao = p;
        this.estados = new Map();
        this._tempos = null;
    },
    // todos os cartões existentes: [{ id, nota, ord, modelo }]
    cartoes() {
        if (this._listaVer === this.vNotas && this._lista)
            return this._lista;
        const out = [];
        this.notas.forEach((n) => {
            if (n.apagada)
                return;
            const m = this.modelos.get(n.modelo);
            ordsDaNota(n, m).forEach((o) => out.push({ id: n.id + ":" + o, nota: n, ord: o, modelo: m }));
        });
        this._lista = out;
        this._listaVer = this.vNotas;
        return out;
    },
    // Estado de memória refeito a partir do estado importado e das revisões, em ordem de horário. Só o vencimento
    // da última resposta depende da configuração (retenção, prova, escala): a estabilidade e a dificuldade dependem
    // só das datas das respostas. Por isso o "núcleo" (estado antes da última resposta) fica guardado no aparelho e
    // uma mudança de configuração refaz apenas um passo por cartão.
    nucleo(c) {
        const b0 = c.nota.base && c.nota.base[c.ord], desde = b0 && b0.state !== FSRSLIB.State.New && b0.last_review ? Number(b0.last_review) : 0;
        // respostas anteriores ao estado importado já estão nele (reimportação do Anki): não contam de novo
        const revs = (this.porCartao.get(c.id) || []).filter((r) => r[1] >= 1 && r[1] <= 4 && r[0] > desde);
        const ult = revs.length ? revs[revs.length - 1] : null, assinatura = revs.length + ":" + (ult ? ult[0] + ":" + ult[1] : 0);
        const memo = this.nucleos.get(c.id);
        if (memo && memo.assinatura === assinatura && memo.base === c.nota.atualizadaEm)
            return memo;
        const b = c.nota.base && c.nota.base[c.ord], ag = agendador(0.9, 36500, false);
        let card = b ? doGravado(b) : cartaoVazio(c.nota.criadaEm || 0);
        for (let i = 0; i < revs.length - 1; i++)
            card = ag.next(card, new Date(revs[i][0]), revs[i][1]).card;
        const n = { assinatura, base: c.nota.atualizadaEm, antes: card, ultimo: ult ? [ult[0], ult[1]] : null };
        this.nucleos.set(c.id, n);
        this._sujos.add(c.id);
        this._agendarGravacao();
        return n;
    },
    // (atalho: a mesma nota e a mesma lista de respostas, do mesmo tamanho, dão o mesmo estado; as respostas novas entram
    // no fim da lista e as removidas trocam a lista, então não é preciso refazer o núcleo a cada consulta)
    estado(c) {
        const lista = this.porCartao.get(c.id), tam = lista ? lista.length : 0, memo = this.estados.get(c.id);
        if (memo && memo.nota === c.nota && memo.lista === lista && memo.tam === tam)
            return memo;
        const n = this.nucleo(c);
        if (memo && memo.n === n) {
            memo.nota = c.nota;
            memo.lista = lista;
            memo.tam = tam;
            return memo;
        }
        const b = c.nota.base && c.nota.base[c.ord];
        // o último passo (vencimento) depende da configuração e da escala: fica guardado com a chave delas e, na abertura
        // seguinte com a mesma chave, não é refeito
        let card, janela;
        if (n.ultimo && this.ctx && n.fim && n.fim.chave === this.ctx.chave)
            ({ card, janela } = n.fim);
        else {
            if (this.ctx)
                this.ctx.janela = null;
            card = n.ultimo ? aplicarResposta(n.antes, n.ultimo[0], n.ultimo[1], this.ctx, c.id) : n.antes;
            janela = this.ctx ? this.ctx.janela : null;
            if (n.ultimo && this.ctx) {
                n.fim = { chave: this.ctx.chave, card, janela };
                this._sujos.add(c.id);
                this._agendarGravacao();
            }
        }
        const e = { card, n, suspenso: !!(b && b.suspenso), janela, nota: c.nota, lista, tam };
        this.estados.set(c.id, e);
        return e;
    },
    _agendarGravacao() {
        if (this._tGravar)
            return;
        this._tGravar = setTimeout(async () => {
            this._tGravar = null;
            const ids = [...this._sujos];
            this._sujos.clear();
            const pares = ids.map((id) => { const n = this.nucleos.get(id); return [id, n ? nucleoParaGravar(n) : undefined]; });
            try {
                await BancoCartoes.gravar("estados", pares);
            }
            catch { /* só acelera a próxima abertura */ }
        }, 3000);
    },
    /* contagens para o plano, a aba Cartões e a reserva de tempo de cada dia */
    resumo(agora = Date.now(), filtro = null) {
        const fim = fimDoDia(agora), hojeD = diaDeEstudo(agora), cc = cfgCartoes(this.ctx && this.ctx.cfg);
        const r = { vencidos: 0, aprendendo: 0, novos: 0, novosHoje: 0, total: 0, porBaralho: new Map(), feitosHoje: 0 };
        const novosFeitos = this.novosIntroduzidos(hojeD);
        this.cartoes().forEach((c) => {
            if (filtro && !filtro(c))
                return;
            const e = this.estado(c);
            if (e.suspenso)
                return;
            const st = e.card.state, b = c.nota.baralho || "Sem baralho";
            const pb = r.porBaralho.get(b) || { vencidos: 0, novos: 0, total: 0 };
            pb.total++;
            r.total++;
            if (st === FSRSLIB.State.New) {
                r.novos++;
                pb.novos++;
            }
            else if (e.card.due.getTime() < fim) {
                r.vencidos++;
                pb.vencidos++;
                if (st !== FSRSLIB.State.Review)
                    r.aprendendo++;
            }
            r.porBaralho.set(b, pb);
        });
        r.novosHoje = Math.max(0, Math.min(r.novos, cc.novosPorDia - novosFeitos));
        this.revisoesDoDia(hojeD).forEach(() => r.feitosHoje++);
        return r;
    },
    revisoesDoDia(dia) {
        const out = [];
        this.revisoes.forEach((doc, k) => { if (k.endsWith("_" + dia))
            Object.entries(doc || {}).forEach(([rid, r]) => Array.isArray(r) && out.push([rid, ...r])); });
        return out;
    },
    // cartões novos que receberam a primeira resposta hoje (limite diário de novos)
    novosIntroduzidos(dia) {
        if (this._novMemo && this._novMemo[0] === this.versao && this._novMemo[1] === dia && this._novMemo[2] === this.porCartao)
            return this._novMemo[3];
        const n = this._novosIntroduzidos(dia);
        this._novMemo = [this.versao, dia, this.porCartao, n];
        return n;
    },
    _novosIntroduzidos(dia) {
        const ini = inicioDoDia(dia);
        let n = 0;
        this.porCartao.forEach((l, id) => {
            if (l.length && l[0][0] >= ini && l[0][0] < ini + 86400e3) {
                const [nid, ord] = id.split(":");
                const nota = this.notas.get(nid);
                if (nota && !(nota.base && nota.base[ord] && nota.base[ord].state !== FSRSLIB.State.New))
                    n++;
            }
        });
        return n;
    },
    // respostas por dia de estudo: novo (primeira resposta do cartão), reforço (outra resposta no mesmo dia da anterior)
    // e revisão (resposta em dia posterior, ou a primeira de um cartão que já veio estudado do Anki); com o tempo gasto
    historicoDiario() {
        if (this._histMemo && this._histMemo[0] === this.versao)
            return this._histMemo[1];
        // dia como número inteiro (o mesmo de diaDeEstudo, sem criar uma data por resposta): rápido com dezenas de milhares
        const porNum = new Map(), MS = { novo: "msNovo", reforco: "msReforco", revisao: "msRevisao" };
        this.porCartao.forEach((l, id) => {
            const [nid, ord] = id.split(":"), nota = this.notas.get(nid), b = nota && nota.base && nota.base[ord];
            const jaEstudado = !!(b && b.state !== undefined && b.state !== FSRSLIB.State.New);
            let diaAnt = null;
            for (let i = 0; i < l.length; i++) {
                const [ts, n, , ms] = l[i];
                if (!(n >= 1 && n <= 4))
                    continue;
                const dia = numDia(ts), tipo = i === 0 && !jaEstudado ? "novo" : dia === diaAnt ? "reforco" : "revisao";
                let d = porNum.get(dia);
                if (!d) {
                    d = { novo: 0, reforco: 0, revisao: 0, msNovo: 0, msReforco: 0, msRevisao: 0, erros: 0 };
                    porNum.set(dia, d);
                }
                d[tipo]++;
                d[MS[tipo]] += Math.min(ms || 0, 120e3);
                if (n === 1)
                    d.erros++;
                diaAnt = dia;
            }
        });
        const dias = new Map([...porNum].map(([k, d]) => [dataDeNum(k), d]));
        this._histMemo = [this.versao, dias];
        return dias;
    },
    // tempo médio por cartão (últimas 500 respostas; 10 s até haver histórico). _tempos: [horário, ms] de todas as
    // respostas com tempo válido, em ordem de horário; a resposta nova entra no fim, e o resto refaz a lista
    segundosPorCartao() {
        if (!this._tempos) {
            const d = [];
            this.revisoes.forEach((doc) => Object.values(doc || {}).forEach((r) => { if (Array.isArray(r) && r[3] > 0 && r[3] < 120e3)
                d.push([r[1], r[3]]); }));
            this._tempos = d.sort((x, y) => x[0] - y[0]);
        }
        const d = this._tempos;
        if (d.length < 20)
            return cfgCartoes(this.ctx && this.ctx.cfg).segundosPorCartao;
        let s = 0;
        const ini = Math.max(0, d.length - 500);
        for (let i = ini; i < d.length; i++)
            s += d[i][1];
        return Math.max(4, Math.round(s / (d.length - ini) / 1000));
    },
    // minutos de flashcards previstos para cada dia: vencidos daquele dia (hoje inclui o que já foi feito hoje) + novos
    previsaoMinutos(diaIni, nDias, filtro = null) {
        const seg = this.segundosPorCartao(), cc = cfgCartoes(this.ctx && this.ctx.cfg), cont = {};
        const ini = inicioDoDia(diaIni), fim = ini + nDias * 86400e3;
        let novos = 0;
        this.cartoes().forEach((c) => {
            if (filtro && !filtro(c))
                return;
            const e = this.estado(c);
            if (e.suspenso)
                return;
            if (e.card.state === FSRSLIB.State.New) {
                novos++;
                return;
            }
            const revs = this.porCartao.get(c.id) || [];
            // revisado hoje: conta no dia de hoje (para a reserva não mudar a cada resposta); a lista está em ordem de horário
            let deHoje = false;
            for (let i = revs.length - 1; i >= 0; i--) {
                const ts = revs[i][0];
                if (ts < ini)
                    break;
                if (ts < ini + 86400e3) {
                    deHoje = true;
                    break;
                }
            }
            const t = deHoje ? ini : Math.max(e.card.due.getTime(), ini);
            if (t >= fim)
                return;
            const d = numDia(Math.max(t, ini) + 1);
            cont[d] = (cont[d] || 0) + 1;
        });
        // novos: até o limite do dia (hoje, descontando os já começados), enquanto houver; cada novo rende ~3 respostas
        const out = {};
        let resta = novos;
        for (let i = 0; i < nDias; i++) {
            const d = addDays(diaIni, i), lim = i === 0 ? Math.max(0, cc.novosPorDia - this.novosIntroduzidos(diaIni)) : cc.novosPorDia;
            const nv = Math.min(resta, lim);
            resta -= nv;
            const n = (cont[numDeData(d)] || 0) + nv * 3;
            if (n)
                out[d] = Math.round((n * seg) / 60);
        }
        return out;
    },
    // por aula do cronograma (ankiMapa: aula → baralhos), no mesmo formato da leitura do Anki
    porAula(mapa, segAtual) {
        const inicio = inicioDoDia(segAtual), agora = Date.now(), fim = fimDoDia(agora), out = {}, em = this._em || agora;
        const aulasDe = new Map();
        Object.entries(mapa || {}).forEach(([aula, decks]) => (decks || []).forEach((d) => { (aulasDe.get(d) || aulasDe.set(d, []).get(d)).push(aula); }));
        this.cartoes().forEach((c) => {
            const aulas = aulasDe.get(c.nota.baralho);
            if (!aulas)
                return;
            const e = this.estado(c);
            if (e.suspenso)
                return;
            const revs = this.porCartao.get(c.id) || [];
            const venc = e.card.state !== FSRSLIB.State.New && e.card.due.getTime() < fim ? 1 : 0;
            let rev = 0;
            for (let i = revs.length - 1; i >= 0 && revs[i][0] >= inicio; i--)
                rev++;
            aulas.forEach((a) => { const o = out[a] || (out[a] = { total: 0, pend: 0, rev: 0, em, app: true }); o.total++; o.pend += venc; o.rev += rev; });
        });
        return out;
    },
    // fila de estudo: aprendendo (vencidos até daqui a 20 min), revisões do dia e novos até o limite
    fila(filtro, agora = Date.now()) {
        const fim = fimDoDia(agora), aprend = [], revs = [], novos = [], cc = cfgCartoes(this.ctx && this.ctx.cfg);
        this.cartoes().forEach((c) => {
            if (filtro && !filtro(c))
                return;
            const e = this.estado(c);
            if (e.suspenso)
                return;
            const st = e.card.state, due = e.card.due.getTime();
            if (st === FSRSLIB.State.New)
                novos.push(c);
            else if (st === FSRSLIB.State.Review) {
                if (due < fim)
                    revs.push([due, c]);
            }
            else if (due < agora + 20 * 60e3)
                aprend.push([due, c]);
            else if (due < fim)
                aprend.push([due, c]);
        });
        const limiteNovos = Math.max(0, cc.novosPorDia - this.novosIntroduzidos(diaDeEstudo(agora)));
        ordenarNovos(novos, this.postoDasAulas(agora));
        return { aprendendo: aprend.sort((a, b) => a[0] - b[0]).map((x) => x[1]), revisoes: revs.sort((a, b) => a[0] - b[0]).map((x) => x[1]),
            novos: novos.slice(0, limiteNovos) };
    },
    // aulas do plano (com a data em que foram assistidas) e a associação aula → baralhos, para a ordem dos novos
    definirAulas(blocos, mapa) { this._aulas = { blocos: blocos || [], mapa: mapa || {} }; this._postoMemo = null; },
    postoDasAulas(agora = Date.now()) {
        const dia = diaDeEstudo(agora), a = this._aulas;
        if (!a)
            return new Map();
        if (this._postoMemo && this._postoMemo[0] === dia && this._postoMemo[1] === a)
            return this._postoMemo[2];
        const p = postoDosBaralhos(a.blocos, a.mapa, dia);
        this._postoMemo = [dia, a, p];
        return p;
    },
    previa(c, agora = Date.now()) {
        const e = this.estado(c), out = {};
        NOTAS_RESPOSTA.forEach(([n]) => { out[n] = aplicarResposta(e.card, agora, n, this.ctx, c.id).due.getTime() - agora; });
        return out;
    },
    /* ---------- alterações ---------- */
    async responder(c, nota, ms) {
        const ts = Date.now(), dia = diaDeEstudo(ts), docId = this.aparelho() + "_" + dia, rid = novoId("r");
        const doc = { ...(this.revisoes.get(docId) || {}), [rid]: [c.id, ts, nota, Math.round(ms || 0)] };
        this.revisoes.set(docId, doc);
        const l = this.porCartao.get(c.id) || [];
        l.push([ts, nota, rid, Math.round(ms || 0)]);
        this.porCartao.set(c.id, l);
        const msR = Math.round(ms || 0);
        if (this._tempos && msR > 0 && msR < 120e3) {
            if (this._tempos.length && this._tempos[this._tempos.length - 1][0] > ts)
                this._tempos = null;
            else
                this._tempos.push([ts, msR]);
        }
        this._desfazer.push({ docId, rid, cartao: c.id });
        if (this._desfazer.length > 20)
            this._desfazer.shift();
        this._emit();
        await BancoCartoes.gravar("revisoes", [[docId, doc]]).catch(() => { });
        CartoesSync.gravarRevisao(docId, rid, doc[rid]);
    },
    async desfazer() {
        const u = this._desfazer.pop();
        if (!u)
            return null;
        const doc = { ...(this.revisoes.get(u.docId) || {}) };
        delete doc[u.rid];
        this.revisoes.set(u.docId, doc);
        const l = (this.porCartao.get(u.cartao) || []).filter((x) => x[2] !== u.rid);
        this.porCartao.set(u.cartao, l);
        this._tempos = null;
        this._emit();
        await BancoCartoes.gravar("revisoes", [[u.docId, doc]]).catch(() => { });
        CartoesSync.gravarRevisao(u.docId, u.rid, null);
        return u.cartao;
    },
    podeDesfazer() { return this._desfazer.length > 0; },
    // manterData: a nota guarda o horário de edição que já tinha (restauração de backup), para não passar à frente
    // de uma edição mais nova feita em outro aparelho
    async salvarNotas(lista, sincronizar = true, avisar = true, manterData = false) {
        const agora = Date.now();
        const notas = lista.map((n) => ({ ...n, atualizadaEm: n.atualizadaEm && (!sincronizar || manterData) ? n.atualizadaEm : agora }));
        notas.forEach((n) => this.notas.set(n.id, n));
        this._notasMudaram(avisar);
        await BancoCartoes.gravar("notas", notas.map((n) => [n.id, n]));
        if (sincronizar)
            CartoesSync.gravarNotas(notas);
    },
    async salvarModelos(lista, sincronizar = true) {
        lista.forEach((m) => this.modelos.set(m.id, m));
        this._notasMudaram();
        await BancoCartoes.gravar("modelos", lista.map((m) => [m.id, m]));
        if (sincronizar)
            CartoesSync.gravarModelos(lista);
    },
    async ocultar(nota, v) {
        const n = this.notas.get(nota.id);
        if (!n)
            return;
        await this.salvarNotas([{ ...n, base: baseOculta(n, this.modelos.get(n.modelo), v) }]);
    },
    async suspender(c, v) {
        const n = this.notas.get(c.nota.id);
        if (!n)
            return;
        const base = { ...(n.base || {}) }, b = base[c.ord] ? { ...base[c.ord] } : paraGravar(cartaoVazio(n.criadaEm || 0));
        b.suspenso = !!v;
        base[c.ord] = b;
        // a base passa a existir para todos os cartões da nota (senão os outros sumiriam ao criar a base de um só)
        ordsDaNota(n, this.modelos.get(n.modelo)).forEach((o) => { if (!base[o])
            base[o] = paraGravar(cartaoVazio(n.criadaEm || 0)); });
        await this.salvarNotas([{ ...n, base }]);
    },
    // avaliação do usuário (👍/👎) guardada na nota, sincronizada como o resto; ocultar = suspender todos os cartões dela
    async avaliar(nota, feedback, ocultar) {
        const n = this.notas.get(nota.id);
        if (!n)
            return;
        const novo = { ...n };
        if (feedback)
            novo.feedback = { ...feedback, em: Date.now(), hash: hashConteudo(n) };
        else
            delete novo.feedback;
        if (ocultar !== undefined)
            novo.base = baseOculta(n, this.modelos.get(n.modelo), ocultar);
        await this.salvarNotas([novo]);
    },
    // Cards antigos: os importados do Anki ou de texto, de antes dos lotes do Claude. Os criados no app nunca entram.
    antigos() { return [...this.notas.values()].filter((n) => !n.apagada && n.origem !== "app" && !String(n.origem || "").startsWith("lote:")); },
    // Retirar = apagar sem perder nada: a nota e as respostas continuam guardadas, marcadas com a hora da retirada,
    // e "restaurar" desfaz (em qualquer aparelho, porque a marca sincroniza com a nota)
    async retirarAntigos(lista, progresso = (_m) => { }) {
        const em = Date.now(), notas = lista.map((n) => ({ ...n, apagada: true, retirada: em }));
        for (let i = 0; i < notas.length; i += 500) {
            progresso(`Retirando ${Math.min(i + 500, notas.length)} de ${notas.length}…`);
            await this.salvarNotas(notas.slice(i, i + 500), true, false);
        }
        this._emit();
        return { em, n: notas.length };
    },
    retiradas() {
        const g = new Map();
        this.notas.forEach((n) => { if (n.apagada && n.retirada)
            g.set(n.retirada, (g.get(n.retirada) || 0) + 1); });
        return [...g].sort((a, b) => b[0] - a[0]);
    },
    async restaurarRetirados(em) {
        const notas = [...this.notas.values()].filter((n) => n.apagada && n.retirada === em).map((n) => { const x = { ...n, apagada: false }; delete x.retirada; return x; });
        for (let i = 0; i < notas.length; i += 500)
            await this.salvarNotas(notas.slice(i, i + 500), true, false);
        this._emit();
        return notas.length;
    },
    // lote: id da imagem nos lotes do Claude (formato v2), para saber depois se a imagem deste aparelho é a atual
    async guardarMidia(nome, blob, sincronizar = true, lote = "") {
        await BancoCartoes.gravar("midia", [[nome, { tipo: blob.type || tipoPeloNome(nome), blob, tam: blob.size, ...(lote ? { lote } : {}) }]]);
        if (this.urls.has(nome)) {
            URL.revokeObjectURL(this.urls.get(nome));
            this.urls.delete(nome);
        }
        if (sincronizar)
            CartoesSync.gravarMidia(nome);
    },
    // nome livre para uma imagem nova: mantém o nome original; se já existir outra com o mesmo nome, numera
    async nomeLivre(nome) {
        const limpo = String(nome || "imagem").replace(/[\\/:*?"<>|]/g, "_");
        if (!(await BancoCartoes.ler("midia", limpo)))
            return limpo;
        const i = limpo.lastIndexOf("."), raiz = i > 0 ? limpo.slice(0, i) : limpo, ext = i > 0 ? limpo.slice(i) : "";
        for (let k = 2;; k++) {
            const n = `${raiz}-${k}${ext}`;
            if (!(await BancoCartoes.ler("midia", n)))
                return n;
        }
    },
    async urlMidia(nome) {
        if (this.urls.has(nome))
            return this.urls.get(nome);
        let m = await BancoCartoes.ler("midia", nome).catch(() => null);
        if (!m) {
            const b = await CartoesSync.baixarMidia(nome);
            if (b) {
                await this.guardarMidia(nome, b, false);
                m = { blob: b };
            }
        }
        if (!m)
            return null;
        const u = URL.createObjectURL(m.blob);
        this.urls.set(nome, u);
        return u;
    },
    // Restaura o arquivo de "Exportar cartões": tipos de nota, notas (a do arquivo entra se for mais nova ou se não
    // existir aqui) e revisões (união por documento; nada se perde). O que mudou vai para a nuvem.
    async restaurar(d) {
        if (!d || !Array.isArray(d.notas) || typeof d.revisoes !== "object")
            throw new Error("o arquivo não é um backup de cartões");
        const modelos = (d.modelos || []).filter((m) => m && m.id && !MODELOS_APP[m.id] && Array.isArray(m.modelos));
        if (modelos.length)
            await this.salvarModelos(modelos);
        const notas = d.notas.filter((n) => n && n.id && Array.isArray(n.campos)
            && (!this.notas.has(n.id) || (n.atualizadaEm || 0) > (this.notas.get(n.id).atualizadaEm || 0)));
        for (let i = 0; i < notas.length; i += 500)
            await this.salvarNotas(notas.slice(i, i + 500), true, false, true);
        const pares = [];
        Object.entries(d.revisoes || {}).forEach(([docId, revs]) => {
            if (!revs || typeof revs !== "object")
                return;
            const atual = this.revisoes.get(docId) || {}, uniao = { ...revs, ...atual };
            if (!igual(uniao, atual)) {
                this.revisoes.set(docId, uniao);
                pares.push([docId, uniao]);
            }
        });
        await BancoCartoes.gravar("revisoes", pares);
        this._indexar();
        this._notasMudaram();
        pares.forEach(([docId, revs]) => CartoesSync._gravar("revisoes", [docId], (F) => F.setDoc(CartoesSync._doc("cartoes_revisoes", docId), { revs: paraNuvemJSON(revs), atualizadoEm: F.serverTimestamp() }, { merge: true })));
        return { notas: notas.length, modelos: modelos.length, revisoes: pares.reduce((a, [, r]) => a + Object.keys(r).length, 0) };
    },
    // dados vindos da nuvem
    async mesclarNotas(obj) {
        const novas = [], reenviar = [];
        Object.values(obj || {}).forEach((n) => {
            if (!n || !n.id)
                return;
            const a = this.notas.get(n.id);
            if (!a || (n.atualizadaEm || 0) > (a.atualizadaEm || 0))
                novas.push(n);
            // a nuvem ficou com uma versão mais antiga (gravação atrasada de outro aparelho): a daqui volta para lá
            else if ((a.atualizadaEm || 0) > (n.atualizadaEm || 0))
                reenviar.push(a);
        });
        if (reenviar.length)
            CartoesSync.gravarNotas(reenviar);
        if (!novas.length)
            return;
        novas.forEach((n) => this.notas.set(n.id, n));
        this._notasMudaram();
        await BancoCartoes.gravar("notas", novas.map((n) => [n.id, n])).catch(() => { });
        CartoesSync.baixarFaltantes();
    },
    async mesclarModelos(obj) {
        const l = Object.values(obj || {}).filter((m) => m && m.id && !igual(this.modelos.get(m.id), m));
        if (!l.length)
            return;
        l.forEach((m) => this.modelos.set(m.id, m));
        this._notasMudaram();
        await BancoCartoes.gravar("modelos", l.map((m) => [m.id, m])).catch(() => { });
    },
    async mesclarRevisoes(docId, revs) {
        const atual = this.revisoes.get(docId) || {};
        // documentos deste aparelho: o que está aqui é o mais novo (a nuvem pode trazer um eco antigo), salvo se o
        // documento não existir mais aqui (o navegador apagou os dados do app): aí vale o da nuvem
        if (docId.startsWith(this.aparelho() + "_") && this.revisoes.has(docId))
            return;
        const novo = revs || {};
        if (igual(atual, novo))
            return;
        // só os cartões com respostas novas ou removidas são refeitos
        const mudou = new Set();
        Object.entries(atual).forEach(([rid, r]) => {
            if (!(rid in novo) && Array.isArray(r)) {
                mudou.add(r[0]);
                this.porCartao.set(r[0], (this.porCartao.get(r[0]) || []).filter((x) => x[2] !== rid));
            }
        });
        Object.entries(novo).forEach(([rid, r]) => {
            if (!(rid in atual) && Array.isArray(r)) {
                mudou.add(r[0]);
                const l = (this.porCartao.get(r[0]) || []).concat([[r[1], r[2], rid, r[3] || 0]]);
                l.sort((a, b) => a[0] - b[0] || (a[2] < b[2] ? -1 : 1));
                this.porCartao.set(r[0], l);
            }
        });
        this.revisoes.set(docId, novo);
        this._tempos = null;
        mudou.forEach((id) => this.estados.delete(id));
        this._emit();
        await BancoCartoes.gravar("revisoes", [[docId, novo]]).catch(() => { });
    },
};
// sempre = false: durante uma sessão de estudo, o que fica por baixo dela (aba Cartões, plano, gráfico) não se refaz a
// cada resposta; atualiza uma vez quando a sessão fecha. A sessão usa sempre = true.
function useCartoes(sempre = false) {
    const [v, setV] = useState(Cartoes.versao);
    useEffect(() => Cartoes.on((x) => { if (sempre || !Cartoes.emSessao)
        setV(x); }), [sempre]);
    return v;
}
/* ---------- sincronização dos flashcards (Firestore) ---------- */
// liga e desliga a sincronização dos cartões junto com o login
Sync.on(() => CartoesSync.talvezLigar());
// o Firestore recusa valores undefined (e listas dentro de listas, que o app não usa): ida e volta em JSON
const paraNuvemJSON = (v) => JSON.parse(JSON.stringify(v));
// o que foi alterado sem login vai na primeira conexão; o resto já está na nuvem (não sobrescreve edições mais novas)
const Pendentes = {
    _k: (t) => "estudos:cartoes-pendentes:" + t,
    ler(t) { try {
        return new Set(JSON.parse(lsGet(this._k(t)) || "[]"));
    }
    catch {
        return new Set();
    } },
    somar(t, ids) { const s = this.ler(t); ids.forEach((i) => s.add(i)); lsSet(this._k(t), JSON.stringify([...s])); },
    limpar(t, ids) { const s = this.ler(t); ids.forEach((i) => s.delete(i)); lsSet(this._k(t), JSON.stringify([...s])); },
};
const CartoesSync = {
    _uid: null, _unsubs: [], _fila: Promise.resolve(), status: "", _ouvintes: new Set(),
    on(fn) { this._ouvintes.add(fn); return () => this._ouvintes.delete(fn); },
    _set(s) { this.status = s; this._ouvintes.forEach((f) => f(s)); },
    pronto() { return !!(Sync._fb && Sync._db && Sync.user); },
    _col(nome) { return Sync._fb.collection(Sync._db, "usuarios", Sync.user.uid, nome); },
    _doc(nome, id) { return Sync._fb.doc(Sync._db, "usuarios", Sync.user.uid, nome, id); },
    talvezLigar() {
        if (!this.pronto() || !Cartoes.pronto) {
            this.desligar();
            return;
        }
        if (this._uid === Sync.user.uid)
            return;
        this.desligar();
        this._uid = Sync.user.uid;
        const F = Sync._fb;
        const erro = (e) => this._set("erro: " + (e.code || e.message));
        // Notas e revisões: só os documentos atualizados depois do último visto (pelo horário do servidor), para que
        // abrir o app não releia tudo a cada vez (o plano gratuito conta leituras por documento).
        const ouvir = (colecao, tipo, aplicar, vazio) => {
            const k = `estudos:cartoes-cursor-${tipo}:${this._uid}`;
            if (vazio)
                lsSet(k, "0"); // aparelho sem os dados (primeira vez, ou o navegador apagou): lê tudo
            const q = F.query(this._col(colecao), F.where("atualizadoEm", ">", F.Timestamp.fromMillis(Number(lsGet(k) || 0))));
            this._unsubs.push(F.onSnapshot(q, (snap) => {
                let max = 0;
                const gravacoes = [];
                snap.docChanges().forEach((ch) => {
                    if (ch.type === "removed")
                        return;
                    const d = ch.doc.data({ serverTimestamps: "estimate" }) || {};
                    gravacoes.push(aplicar(ch.doc.id, d));
                    if (!ch.doc.metadata.hasPendingWrites && d.atualizadoEm && d.atualizadoEm.toMillis)
                        max = Math.max(max, d.atualizadoEm.toMillis());
                });
                // o cursor só avança depois que o recebido está gravado no aparelho (fechar o app no meio não perde nada);
                // margem de 1 min: um documento gravado quase junto não fica para trás
                Promise.all(gravacoes).then(() => { if (max)
                    lsSet(k, String(Math.max(Number(lsGet(k) || 0), max - 60e3))); }).catch(() => { });
            }, erro));
        };
        ouvir("cartoes_notas", "notas", (id, d) => Cartoes.mesclarNotas(d.notas), !Cartoes.notas.size);
        ouvir("cartoes_revisoes", "revisoes", (id, d) => Cartoes.mesclarRevisoes(id, d.revs || {}), !Cartoes.revisoes.size);
        this._unsubs.push(F.onSnapshot(this._doc("cartoes_meta", "modelos"), (snap) => {
            if (snap.exists())
                Cartoes.mesclarModelos((snap.data() || {}).modelos);
        }, erro));
        this.baixarFaltantes();
        this._set("ligado");
        this.enviarPendentes();
    },
    desligar() { this._unsubs.forEach((u) => { try {
        u();
    }
    catch { } }); this._unsubs = []; this._uid = null; },
    _enfileirar(fn) { this._fila = this._fila.then(fn).catch((e) => this._set("erro: " + (e.code || e.message))); return this._fila; },
    // Fica marcado como pendente até o servidor confirmar: sem login, sem conexão, cota do dia esgotada ou app fechado
    // no meio do envio, a gravação é refeita na próxima conexão (todas podem ser repetidas sem efeito colateral).
    // o status mostra erro enquanto alguma gravação continuar falhando (uma que dá certo não esconde a outra)
    _falhas: new Map(),
    _gravar(tipo, ids, fn) {
        Pendentes.somar(tipo, ids);
        if (!this.pronto())
            return Promise.resolve();
        const chave = tipo + ":" + ids.slice(0, 3).join(",");
        return this._enfileirar(async () => {
            try {
                await fn(Sync._fb);
                Pendentes.limpar(tipo, ids);
                if (this._falhas.delete(chave))
                    this._set(this._falhas.size ? "erro: " + [...this._falhas.values()][0] : "ligado");
            }
            catch (e) {
                Pendentes.somar(tipo, ids);
                this._falhas.set(chave, e.code || e.message);
                throw e;
            }
        });
    },
    // o que foi gravado sem login vai quando a conexão existir: as revisões deste aparelho (documentos só dele) e as
    // notas, tipos de nota e imagens alterados nesse período
    async enviarPendentes() {
        const ms = Pendentes.ler("modelos"), ns = Pendentes.ler("notas"), rs = Pendentes.ler("revisoes"), im = Pendentes.ler("midia");
        const sumiu = (tipo, ids, existe) => Pendentes.limpar(tipo, [...ids].filter((i) => !existe(i)));
        sumiu("modelos", ms, (i) => Cartoes.modelos.has(i));
        sumiu("notas", ns, (i) => Cartoes.notas.has(i));
        sumiu("revisoes", rs, (i) => Cartoes.revisoes.has(i));
        if (ms.size)
            this.gravarModelos([...ms].map((id) => Cartoes.modelos.get(id)).filter(Boolean));
        if (ns.size)
            this.gravarNotas([...ns].map((id) => Cartoes.notas.get(id)).filter(Boolean));
        rs.forEach((docId) => {
            const revs = Cartoes.revisoes.get(docId);
            if (revs)
                this._gravar("revisoes", [docId], (F) => F.setDoc(this._doc("cartoes_revisoes", docId), { revs: paraNuvemJSON(revs), atualizadoEm: F.serverTimestamp() }, { merge: true }));
        });
        im.forEach((nome) => this.gravarMidia(nome));
        await this._fila;
    },
    // cada lote é uma gravação independente: um lote com problema não segura os outros
    gravarNotas(notas) {
        if (!notas.length)
            return Promise.resolve();
        const porLote = new Map();
        notas.forEach((n) => { const l = loteDaNota(n.id); (porLote.get(l) || porLote.set(l, []).get(l)).push(n); });
        const tamanhos = new Map();
        Cartoes.notas.forEach((n) => { const l = loteDaNota(n.id); if (porLote.has(l))
            tamanhos.set(l, (tamanhos.get(l) || 0) + JSON.stringify(n).length); });
        return Promise.all([...porLote].map(([lote, l]) => this._gravar("notas", l.map((n) => n.id), async (F) => {
            const tam = tamanhos.get(lote) || 0;
            if (tam > 900e3)
                throw new Error(`lote ${lote} de notas com ${fmtTam(tam)}, acima do limite de 1 MiB do Firestore`);
            // cada nota substituída inteira (mergeFields): um campo removido não sobrevive na nuvem
            for (let i = 0; i < l.length; i += 400) {
                const parte = l.slice(i, i + 400), dados = { notas: {}, atualizadoEm: F.serverTimestamp() };
                parte.forEach((n) => { dados.notas[n.id] = paraNuvemJSON(n); });
                await F.setDoc(this._doc("cartoes_notas", lote), dados, { mergeFields: [...parte.map((n) => new F.FieldPath("notas", n.id)), "atualizadoEm"] });
            }
        })));
    },
    gravarModelos(lista) {
        if (!lista.length)
            return Promise.resolve();
        const dados = { modelos: {} };
        lista.forEach((m) => { dados.modelos[m.id] = paraNuvemJSON(m); });
        return this._gravar("modelos", lista.map((m) => m.id), (F) => F.setDoc(this._doc("cartoes_meta", "modelos"), dados, { mergeFields: lista.map((m) => new F.FieldPath("modelos", m.id)) }));
    },
    gravarRevisao(docId, rid, valor) {
        return this._gravar("revisoes", [docId], (F) => F.setDoc(this._doc("cartoes_revisoes", docId), { revs: { [rid]: valor === null ? F.deleteField() : paraNuvemJSON(valor) }, atualizadoEm: F.serverTimestamp() }, { merge: true }));
    },
    // imagem em um documento (ou em partes de até ~900 KB, se for maior)
    // a imagem é lida do aparelho na hora do envio: milhares de imagens na fila não ficam todas na memória
    gravarMidia(nome) {
        const id = idMidia(nome);
        return this._gravar("midia", [nome], async (F) => {
            const m = await BancoCartoes.ler("midia", nome);
            if (!m)
                return;
            const blob = m.blob;
            const b = new Uint8Array(await blob.arrayBuffer()), PARTE = 900 * 1024, n = Math.ceil(b.length / PARTE) || 1;
            if (n === 1) {
                await F.setDoc(this._doc("cartoes_midia", id), { nome, tipo: blob.type || tipoPeloNome(nome), dados: F.Bytes.fromUint8Array(b) });
                return;
            }
            for (let i = 0; i < n; i++)
                await F.setDoc(this._doc("cartoes_midia", id + "_p" + i), { dados: F.Bytes.fromUint8Array(b.subarray(i * PARTE, (i + 1) * PARTE)) });
            await F.setDoc(this._doc("cartoes_midia", id), { nome, tipo: blob.type || tipoPeloNome(nome), partes: n });
        });
    },
    // imagens citadas nas notas que ainda não estão neste aparelho (para estudar sem internet depois)
    baixarFaltantes() {
        clearTimeout(this._tFaltantes);
        this._tFaltantes = setTimeout(async () => {
            if (!this.pronto() || this._baixando)
                return;
            // em dados móveis ou com economia de dados ligada, as imagens vêm só quando o cartão aparece
            if (dadosMoveis())
                return;
            this._baixando = true;
            try {
                const nomes = new Set();
                Cartoes.notas.forEach((n) => { if (!n.apagada)
                    n.campos.forEach((c) => imagensDoHtml(c).forEach((x) => nomes.add(x))); });
                const tem = new Set(await BancoCartoes.chaves("midia").catch(() => []));
                for (const nome of nomes) {
                    if (tem.has(nome) || !this.pronto())
                        continue;
                    const b = await this.baixarMidia(nome);
                    if (b)
                        await Cartoes.guardarMidia(nome, b, false);
                }
            }
            finally {
                this._baixando = false;
            }
        }, 5000);
    },
    _ausentes: new Set(), // imagens que a nuvem não tem (nesta sessão): não pergunta de novo a cada exibição
    async baixarMidia(nome) {
        if (!this.pronto() || this._ausentes.has(nome))
            return null;
        const F = Sync._fb, id = idMidia(nome);
        try {
            const s = await F.getDoc(this._doc("cartoes_midia", id));
            if (!s.exists()) {
                this._ausentes.add(nome);
                return null;
            }
            const d = s.data();
            if (d.dados)
                return new Blob([d.dados.toUint8Array()], { type: d.tipo });
            const partes = [];
            for (let i = 0; i < d.partes; i++) {
                const p = await F.getDoc(this._doc("cartoes_midia", id + "_p" + i));
                if (!p.exists())
                    return null;
                partes.push(p.data().dados.toUint8Array());
            }
            return new Blob(partes, { type: d.tipo });
        }
        catch {
            return null;
        }
    },
};
/* ---------- importação da coleção do Anki (.colpkg/.apkg) ---------- */
// protobuf mínimo: campo -> lista de valores (varint como número, bytes como Uint8Array)
function lerProto(b) {
    const out = {};
    let i = 0;
    const varint = () => { let r = 0, m = 1, x; do {
        x = b[i++];
        r += (x & 0x7f) * m;
        m *= 128;
    } while (x & 0x80); return r; };
    while (i < b.length) {
        const k = varint(), campo = Math.floor(k / 8), tipo = k & 7;
        let v;
        if (tipo === 0)
            v = varint();
        else if (tipo === 2) {
            const n = varint();
            v = b.subarray(i, i + n);
            i += n;
        }
        else if (tipo === 1) {
            v = b.subarray(i, i + 8);
            i += 8;
        }
        else if (tipo === 5) {
            v = b.subarray(i, i + 4);
            i += 4;
        }
        else
            break;
        (out[campo] || (out[campo] = [])).push(v);
    }
    return out;
}
const texto8 = (v) => (v ? new TextDecoder().decode(v) : "");
async function importarAnki(arquivo, progresso = (_msg) => { }) {
    progresso("Abrindo o pacote…");
    const { SQL, L } = await AnkiLocal.carregar();
    const bytes = new Uint8Array(await arquivo.arrayBuffer());
    const ehZip = bytes[0] === 0x50 && bytes[1] === 0x4b;
    const itens = ehZip ? L.listarZip(bytes) : null;
    const { db } = await L.abrir(SQL, { principal: ehZip ? bytes : bytes.slice() }, (b) => AnkiLocal.inflar(b));
    const todas = (sql) => { const st = db.prepare(sql), out = []; try {
        while (st.step())
            out.push(st.get());
    }
    finally {
        st.free();
    } return out; };
    try {
        const tabelas = new Set(todas("SELECT name FROM sqlite_master WHERE type='table'").map((r) => r[0]));
        const crt = Number(todas("SELECT crt FROM col")[0][0]) * 1000;
        progresso("Lendo tipos de nota…");
        const modelos = new Map();
        if (tabelas.has("notetypes")) {
            todas("SELECT id, name, config FROM notetypes").forEach(([id, nome, conf]) => {
                const p = lerProto(conf || new Uint8Array());
                modelos.set(String(id), { id: "a" + id, nome: String(nome), tipo: Number((p[1] || [0])[0]) === 1 ? 1 : 0, css: texto8((p[3] || [])[0]), campos: [], modelos: [] });
            });
            todas("SELECT ntid, ord, name FROM fields ORDER BY ntid, ord").forEach(([nt, ord, nome]) => { const m = modelos.get(String(nt)); if (m)
                m.campos[ord] = String(nome); });
            todas("SELECT ntid, ord, name, config FROM templates ORDER BY ntid, ord").forEach(([nt, ord, nome, conf]) => {
                const m = modelos.get(String(nt)), p = lerProto(conf || new Uint8Array());
                if (m)
                    m.modelos[ord] = { nome: String(nome), frente: texto8((p[1] || [])[0]), verso: texto8((p[2] || [])[0]) };
            });
        }
        else {
            const js = JSON.parse(todas("SELECT models FROM col")[0][0] || "{}");
            Object.values(js).forEach((m) => modelos.set(String(m.id), { id: "a" + m.id, nome: m.name, tipo: m.type === 1 ? 1 : 0, css: m.css || "",
                campos: (m.flds || []).sort((a, b) => a.ord - b.ord).map((f) => f.name),
                modelos: (m.tmpls || []).sort((a, b) => a.ord - b.ord).map((t) => ({ nome: t.name, frente: t.qfmt, verso: t.afmt })) }));
        }
        const baralhos = new Map(L.baralhosDaColecao({ db }).map((d) => [String(d.id), d.nome]));
        progresso("Lendo o histórico de revisões…");
        const revlog = new Map();
        todas("SELECT id, cid, ease, type FROM revlog ORDER BY id").forEach(([id, cid, ease, tipo]) => {
            if (!(ease >= 1 && ease <= 4) || tipo === 4 || tipo === 5)
                return; // 4 e 5 = reagendamento manual
            const l = revlog.get(String(cid)) || [];
            l.push([Number(id), Number(ease)]);
            revlog.set(String(cid), l);
        });
        progresso("Lendo notas e cartões…");
        const notas = new Map();
        todas("SELECT id, mid, flds, tags FROM notes").forEach(([id, mid, flds, tags]) => {
            const m = modelos.get(String(mid));
            notas.set(String(id), { id: "a" + id, modelo: m ? m.id : "m_basico", campos: String(flds).split("\x1f"),
                tags: String(tags || "").trim().split(/\s+/).filter(Boolean), baralho: "", criadaEm: Number(id), atualizadaEm: 0, origem: "anki", base: {} });
        });
        const agora = Date.now(), semFsrs = { n: 0 };
        const ag = agendador(0.9, 36500, false);
        let posicao = 0;
        todas("SELECT id, nid, did, odid, ord, type, queue, due, odue, ivl, reps, lapses, data FROM cards ORDER BY nid, ord").forEach(([id, nid, did, odid, ord, tipo, fila, due, odue, ivl, reps, lapses, data]) => {
            const n = notas.get(String(nid));
            if (!n)
                return;
            if (!n.baralho)
                n.baralho = baralhos.get(String(Number(odid) ? odid : did)) || "Sem baralho";
            let dados = {};
            try {
                dados = JSON.parse(data || "{}");
            }
            catch { }
            const venc = Number(odid) && Number(odue) ? Number(odue) : Number(due);
            const hist = revlog.get(String(id)) || [];
            const ultima = hist.length ? hist[hist.length - 1][0] : null;
            let card;
            if (Number(tipo) === 0) {
                card = paraGravar(cartaoVazio(n.criadaEm));
                n.posicao = n.posicao ?? (Number(due) || posicao++);
            }
            else {
                let s = Number(dados.s), d = Number(dados.d);
                if (!(s > 0 && d > 0)) {
                    // sem o FSRS ligado no Anki: o estado de memória vem do histórico de revisões, como faz o FSRS Helper
                    semFsrs.n++;
                    let c = cartaoVazio(hist.length ? hist[0][0] : n.criadaEm);
                    hist.forEach(([ts, e]) => { c = ag.next(c, new Date(ts), e).card; });
                    s = hist.length ? c.stability : Math.max(0.5, Number(ivl) || 1);
                    d = hist.length ? c.difficulty : 5;
                }
                // revisão e aprendizado entre dias (fila 3): "due" em dias desde a criação da coleção (crt já está na hora
                // da virada do dia); aprendizado do mesmo dia: segundos desde 1970
                const emDias = Number(tipo) === 2 || Number(fila) === 3;
                const dueMs = emDias ? crt + venc * 86400e3 : venc * 1000;
                card = { due: dueMs, stability: s, difficulty: d, elapsed_days: 0, scheduled_days: Math.max(0, Number(ivl) || 0),
                    learning_steps: 0, reps: Number(reps) || hist.length, lapses: Number(lapses) || 0,
                    state: Number(tipo) === 2 ? FSRSLIB.State.Review : Number(tipo) === 3 ? FSRSLIB.State.Relearning : FSRSLIB.State.Learning,
                    last_review: ultima || (Number(tipo) === 2 ? dueMs - Math.max(1, Number(ivl) || 1) * 86400e3 : agora) };
            }
            if (Number(fila) === -1)
                card.suspenso = true;
            n.base[Number(ord)] = card;
        });
        // imagens citadas nas notas
        progresso("Lendo as imagens…");
        const citadas = new Set();
        notas.forEach((n) => n.campos.forEach((c) => imagensDoHtml(c).forEach((x) => citadas.add(x))));
        // imagens fixas dos modelos (ex.: "_logo.png") e do CSS (url(...))
        modelos.forEach((m) => {
            m.modelos.forEach((t) => [t.frente, t.verso].forEach((h) => imagensDoHtml(h).forEach((x) => citadas.add(x))));
            String(m.css || "").replace(/url\(\s*["']?([^"')]+)["']?\s*\)/gi, (_, x) => { if (!/^(data|https?):/i.test(x))
                citadas.add(decod(x)); return ""; });
        });
        const midias = [];
        if (itens && itens.media) {
            let bruto = await L.extrairZip(bytes, itens.media, (b) => AnkiLocal.inflar(b)), nomes = {};
            if (bruto[0] === 0x7b)
                nomes = JSON.parse(new TextDecoder().decode(bruto));
            else {
                if (bruto[0] === 0x28 && bruto[1] === 0xb5)
                    bruto = L.descomprimirZstd(bruto);
                (lerProto(bruto)[1] || []).forEach((ent, i) => { const p = lerProto(ent); nomes[String(p[255] ? p[255][0] : i)] = texto8((p[1] || [])[0]); });
            }
            Object.entries(nomes).forEach(([arq, nome]) => { if (citadas.has(nome) && itens[arq])
                midias.push({ arq, nome }); });
        }
        const lista = [...notas.values()].filter((n) => Object.keys(n.base).length);
        lista.forEach((n) => { n.atualizadaEm = agora; });
        return { modelos: [...modelos.values()].filter((m) => m.modelos.length), notas: lista, midias, semFsrs: semFsrs.n,
            lerMidia: async (m) => { let b = await L.extrairZip(bytes, itens[m.arq], (x) => AnkiLocal.inflar(x)); if (b[0] === 0x28 && b[1] === 0xb5 && b[2] === 0x2f && b[3] === 0xfd)
                b = L.descomprimirZstd(b); return b; },
            faltando: [...citadas].filter((x) => !midias.some((m) => m.nome === x)).length };
    }
    finally {
        db.close();
    }
}
// grava o que foi lido; imagens comprimidas uma a uma (para não esgotar a memória do aparelho)
async function gravarImportacao(r, progresso = (_msg) => { }) {
    await Cartoes.salvarModelos(r.modelos);
    for (let i = 0; i < r.notas.length; i += 500) {
        progresso(`Gravando notas ${Math.min(i + 500, r.notas.length)} de ${r.notas.length}…`);
        await Cartoes.salvarNotas(r.notas.slice(i, i + 500).map((n) => ({ ...n, atualizadaEm: Date.now() })), true, false);
    }
    Cartoes._emit();
    let antes = 0, depois = 0;
    for (let i = 0; i < r.midias.length; i++) {
        if (i % 10 === 0)
            progresso(`Comprimindo imagens ${i + 1} de ${r.midias.length}…`);
        const m = r.midias[i];
        try {
            const b = await r.lerMidia(m), blob = new Blob([b], { type: tipoPeloNome(m.nome) }), c = await comprimirImagem(blob);
            antes += blob.size;
            depois += c.size;
            await Cartoes.guardarMidia(m.nome, c);
        }
        catch { /* imagem ilegível: o cartão mostra o nome no lugar */ }
    }
    return { antes, depois };
}
/* ---------- importação de texto + imagens (cartões montados fora, ex.: pelo Claude) ---------- */
// linhas "frente<TAB>verso[<TAB>tags]" (ou ; ou ,), ou JSON [{ frente, verso, baralho, tags }]
function lerCartoesTexto(texto) {
    const t = String(texto || "").replace(/^\uFEFF/, "").trim();
    if (!t)
        return [];
    if (t[0] === "[" || t[0] === "{") {
        let j;
        try {
            j = JSON.parse(t);
        }
        catch {
            return [];
        }
        return (Array.isArray(j) ? j : j.cartoes || []).map((c) => ({ frente: String(c.frente ?? c.front ?? ""), verso: String(c.verso ?? c.back ?? ""),
            baralho: c.baralho || c.deck || "", tags: Array.isArray(c.tags) ? c.tags : String(c.tags || "").split(/\s+/).filter(Boolean) }))
            .filter((c) => c.frente);
    }
    const linhas = t.split(/\r?\n/).filter((l) => l.trim() && !l.startsWith("#"));
    const sep = /\t/.test(linhas[0]) ? "\t" : ";";
    const tab = sep === "\t" ? linhas.map((l) => l.split("\t")) : lerTabela(linhas.join("\n"), ";");
    return tab.map((c) => ({ frente: c[0] || "", verso: c[1] || "", baralho: "", tags: String(c[2] || "").split(/\s+/).filter(Boolean) }))
        .filter((c) => c.frente.trim());
}
/* ---------- lotes do Claude: cartões enviados direto ao app ----------
   O Claude, no projeto de flashcards, publica cada lote aprovado na pasta lotes/ deste site, cifrado (AES-GCM com
   chave derivada da "chave dos lotes" por PBKDF2): o repositório é público, e só quem tem a chave lê. O índice
   (lotes/indice.bin) lista os lotes; o app importa os novos ou reenviados e guarda o que já importou na configuração,
   que sincroniza entre os aparelhos (um lote importado num aparelho não é importado de novo no outro).
   Desde a 3.0 o app lê lotes/v2 (gerado no repositório a partir de lotes/ pelo .github/lotes_v2.mjs): o texto de cada
   lote sem as imagens, e cada imagem num arquivo próprio, v2/img/<id>.bin, com o id tirado do conteúdo. Numa
   correção, só baixa o texto e as imagens cujo id mudou. Lote que ainda não está em v2 (ou com outra versão) vem de
   lotes/, como antes. */
const LOTES_SAL = "estudos-lotes-v1", LOTES_ITER = 200000, LOTES_MAGICO = "ELT1", LOTES_IMG = "ELI1";
const ID_IMG = /^[0-9a-f]{32}$/;
const Lotes = {
    _k: null, _kTexto: null,
    async chave(texto) {
        if (this._kTexto === texto && this._k)
            return this._k;
        const enc = new TextEncoder();
        const base = await crypto.subtle.importKey("raw", enc.encode(texto), "PBKDF2", false, ["deriveKey"]);
        this._k = await crypto.subtle.deriveKey({ name: "PBKDF2", salt: enc.encode(LOTES_SAL), iterations: LOTES_ITER, hash: "SHA-256" }, base, { name: "AES-GCM", length: 256 }, false, ["decrypt", "encrypt"]);
        this._kTexto = texto;
        return this._k;
    },
    // arquivo: "ELT1" + nonce (12 bytes) + JSON comprimido (gzip) e cifrado
    async abrir(buf, texto) {
        const b = new Uint8Array(buf), mag = new TextEncoder().encode(LOTES_MAGICO);
        if (b.length < 32 || mag.some((x, i) => b[i] !== x))
            throw new Error("arquivo de lote inválido");
        let claro;
        try {
            claro = await crypto.subtle.decrypt({ name: "AES-GCM", iv: b.slice(4, 16), additionalData: mag }, await this.chave(texto), b.slice(16));
        }
        catch {
            throw new Error("a chave dos lotes não abre este arquivo (confira a chave em Ajustes)");
        }
        const txt = await new Response(new Blob([claro]).stream().pipeThrough(new DecompressionStream("gzip"))).text();
        return JSON.parse(txt);
    },
    // o mesmo formato, no sentido contrário (o relatório de avaliações que vai para o Claude)
    async cifrar(obj, texto) {
        const mag = new TextEncoder().encode(LOTES_MAGICO), iv = crypto.getRandomValues(new Uint8Array(12));
        const gz = new Uint8Array(await new Response(new Blob([JSON.stringify(obj)]).stream().pipeThrough(new CompressionStream("gzip"))).arrayBuffer());
        const c = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: mag }, await this.chave(texto), gz));
        const out = new Uint8Array(4 + 12 + c.length);
        out.set(mag);
        out.set(iv, 4);
        out.set(c, 16);
        return out;
    },
    async baixar(nome, texto) {
        const r = await fetch(`lotes/${nome}?t=${Date.now()}`, { cache: "no-store" });
        if (r.status === 404)
            return null;
        if (!r.ok)
            throw new Error(`não foi possível baixar ${nome} (HTTP ${r.status})`);
        return this.abrir(await r.arrayBuffer(), texto);
    },
    // os dois índices: de cada lote, a entrada de v2 quando ela é da mesma versão (hash) da de lotes/
    async indice(texto) {
        const [d1, d2] = await Promise.all([this.baixar("indice.bin", texto), this.baixar("v2/indice.bin", texto).catch(() => null)]);
        const valida = (l) => l && l.id && l.arquivo && /^[\w.-]+$/.test(l.arquivo);
        const v2 = new Map((d2 && Array.isArray(d2.lotes) ? d2.lotes : []).filter(valida).map((l) => [l.id, l]));
        return (d1 && Array.isArray(d1.lotes) ? d1.lotes : []).filter(valida).map((l) => {
            const x = v2.get(l.id);
            return x && x.hash === l.hash ? { ...x, pasta: "v2/" } : l;
        });
    },
    // uma imagem de v2/img: "ELI1" + nonce (12 bytes) + imagem cifrada; o id entra nos dados autenticados
    async imagem(id, texto) {
        if (!ID_IMG.test(id))
            throw new Error("imagem de lote com id inválido");
        const r = await fetch(`lotes/v2/img/${id}.bin`); // o conteúdo de um id nunca muda: o cache do navegador vale
        if (!r.ok)
            throw new Error(`não foi possível baixar uma imagem do lote (HTTP ${r.status})`);
        const b = new Uint8Array(await r.arrayBuffer()), enc = new TextEncoder(), mag = enc.encode(LOTES_IMG);
        if (b.length < 32 || mag.some((x, i) => b[i] !== x))
            throw new Error("arquivo de imagem de lote inválido");
        let claro;
        try {
            claro = new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: b.slice(4, 16), additionalData: enc.encode(LOTES_IMG + id) }, await this.chave(texto), b.slice(16)));
        }
        catch {
            throw new Error("a chave dos lotes não abre uma imagem do lote");
        }
        return claro;
    },
    // grava uma imagem de v2 (comprimida, como na importação) com o id, para não baixá-la de novo; nomes: todos os
    // nomes com esse conteúdo (a mesma imagem citada com dois nomes é baixada uma vez só)
    async guardarImagem(nomes, id, texto, sincronizar) {
        const b = await this.imagem(id, texto), blob = await comprimirImagem(new Blob([b], { type: tipoImagem(b, nomes[0]) }));
        for (const nome of nomes)
            await Cartoes.guardarMidia(nome, blob, sincronizar, id);
    },
    // imagens de um lote v2 que este aparelho não tem com o mesmo id ({nome: [id, bytes]} -> [[id, [nomes]], ...])
    async imagensFaltando(mapa, soAsQueExistem = false) {
        const porId = new Map();
        for (const [nome, v] of Object.entries(mapa || {})) {
            const id = Array.isArray(v) ? v[0] : v;
            if (!ID_IMG.test(String(id)))
                continue;
            const m = await BancoCartoes.ler("midia", nome).catch(() => null);
            if ((m && m.lote === id) || (soAsQueExistem && !m))
                continue;
            (porId.get(id) || porId.set(id, []).get(id)).push(nome);
        }
        return [...porId];
    },
    pendentes(lista, feitos) { return lista.filter((l) => (feitos || {})[l.id] !== l.hash); },
    // Nota: id fixo pelo GUID do lote. Reenviar um lote corrigido troca o texto e mantém o agendamento e as respostas.
    // O que é do usuário não se perde: "Minhas anotações" (cartão do Claude) nunca é trocado; frente e verso editados
    // no app ficam como ele deixou, e a versão nova do Claude fica guardada em loteNovo (o editor oferece usar);
    // nota apagada por ele não volta. Cartão ocultado como mal feito volta quando o Claude manda uma versão diferente.
    notasDoLote(d, agora = Date.now()) {
        const ids = new Set(), r = { notas: [], sairam: [], novas: 0, editadas: 0, corrigidas: 0, apagadasVoce: 0 };
        (d.notas || []).filter((n) => n && n.guid && n.frente).forEach((n, i) => {
            const id = "g_" + String(n.guid).replace(/[^\w.-]/g, "_"), ex = Cartoes.notas.get(id);
            ids.add(id);
            if (ex && ex.apagada && !ex.apagadaPeloLote) {
                r.apagadasVoce++;
                return;
            }
            const frente = String(n.frente), verso = String(n.verso || ""), h = hashTexto(frente, verso);
            const modelo = n.modelo === "claude" ? "m_claude" : n.modelo === "omissao" || (n.modelo !== "basico" && numerosOmissao(frente).length > 0) ? "m_omissao" : "m_basico";
            const anot = ex && ex.modelo === "m_claude" ? (ex.campos || [])[2] || "" : "";
            const editada = !!(ex && !ex.apagada && ex.loteHash && hashConteudo(ex) !== ex.loteHash);
            const nota = { ...(ex || {}), id, baralho: String(n.baralho || d.titulo || "Lotes do Claude"), tags: Array.isArray(n.tags) ? n.tags.map(String) : [],
                criadaEm: ex ? ex.criadaEm : agora + i, origem: "lote:" + d.id, base: ex ? ex.base || {} : {}, apagada: false };
            // ordem do curso mandada pelo lote (vale também para nota que já existia; sem posição no lote, fica a anterior)
            const pos = n.posicao === null || n.posicao === undefined || n.posicao === "" ? NaN : Number(n.posicao);
            if (Number.isFinite(pos))
                nota.posicao = pos;
            else if (ex && ex.posicao !== undefined)
                nota.posicao = ex.posicao;
            else
                delete nota.posicao;
            delete nota.apagadaPeloLote;
            if (editada) {
                // fica o texto do usuário; a versão nova do Claude (se mudou) fica à disposição no editor
                if (h !== ex.loteHash)
                    nota.loteNovo = { frente, verso, hash: h, em: agora };
                else
                    delete nota.loteNovo;
                if (modelo === "m_claude" && ex.modelo !== "m_claude") {
                    nota.modelo = "m_claude";
                    nota.campos = [...(ex.campos || []).slice(0, 2), ""];
                }
                r.editadas++;
            }
            else {
                nota.modelo = modelo;
                nota.campos = modelo === "m_claude" ? [frente, verso, anot] : [frente, verso];
                nota.loteHash = h;
                delete nota.loteNovo;
            }
            const fb = ex && ex.feedback;
            if (fb && fb.nota === "ruim" && fb.ocultar && !fb.corrigido && !editada && fb.hash && fb.hash !== h) {
                nota.feedback = { ...fb, corrigido: agora };
                nota.base = baseOculta(nota, Cartoes.modelos.get(nota.modelo) || MODELOS_APP[nota.modelo], false);
                r.corrigidas++;
            }
            if (!ex || ex.apagada)
                r.novas++;
            r.notas.push(nota);
        });
        // nota que saiu do lote é apagada, a menos que o usuário tenha mexido nela (texto ou anotações)
        r.sairam = [...Cartoes.notas.values()].filter((n) => n.origem === "lote:" + d.id && !ids.has(n.id) && !n.apagada
            && !(n.loteHash && hashConteudo(n) !== n.loteHash) && !(n.modelo === "m_claude" && (n.campos || [])[2]))
            .map((n) => ({ ...n, apagada: true, apagadaPeloLote: true }));
        return r;
    },
    async importar(meta, texto, progresso = (_m) => { }) {
        progresso(`Baixando ${meta.titulo || meta.id}…`);
        const d = await this.baixar((meta.pasta || "") + meta.arquivo, texto);
        if (!d || d.formato !== "lote-estudos" || d.id !== meta.id)
            throw new Error(`o arquivo do lote ${meta.id} não confere com o índice`);
        let imagens = 0, imagensIguais = 0;
        if (d.versao === 2) {
            // v2: só as imagens que este aparelho não tem com o mesmo id, 4 de cada vez
            const alvo = await this.imagensFaltando(d.imagens);
            imagens = alvo.reduce((s, [, nomes]) => s + nomes.length, 0);
            imagensIguais = Object.keys(d.imagens || {}).length - imagens;
            let i = 0, feitas = 0;
            const trabalhar = async () => {
                while (i < alvo.length) {
                    const [id, nomes] = alvo[i++];
                    await this.guardarImagem(nomes, id, texto, true);
                    if (++feitas % 5 === 0)
                        progresso(`${meta.titulo || meta.id}: imagens ${feitas} de ${alvo.length}…`);
                }
            };
            await Promise.all(Array.from({ length: Math.min(4, alvo.length) }, trabalhar));
        }
        else {
            const nomes = Object.keys(d.midia || {});
            for (let i = 0; i < nomes.length; i++) {
                if (i % 5 === 0)
                    progresso(`Imagens ${i + 1} de ${nomes.length}…`);
                const bin = Uint8Array.from(atob(d.midia[nomes[i]]), (ch) => ch.charCodeAt(0));
                await Cartoes.guardarMidia(nomes[i], await comprimirImagem(new Blob([bin], { type: tipoImagem(bin, nomes[i]) })));
            }
            imagens = nomes.length;
        }
        const { notas, sairam, novas, editadas, corrigidas, apagadasVoce } = this.notasDoLote(d);
        for (let i = 0; i < notas.length; i += 500) {
            progresso(`Gravando notas ${Math.min(i + 500, notas.length)} de ${notas.length}…`);
            await Cartoes.salvarNotas(notas.slice(i, i + 500), true, false);
        }
        if (sairam.length)
            await Cartoes.salvarNotas(sairam, true, false);
        Cartoes._emit();
        return { notas: notas.length, novas, atualizadas: notas.length - novas, removidas: sairam.length, imagens, imagensIguais,
            editadas, corrigidas, apagadasVoce };
    },
    // Lotes já importados nesta conta (em qualquer aparelho): as imagens deste aparelho passam a ser as do lote v2, com
    // o id. Vale para as que vieram de uma importação anterior à 3.0 ou da nuvem (sem id) e para as corrigidas numa
    // importação feita em outro aparelho (id antigo). Uma vez por versão de cada lote, em segundo plano, fora dos dados
    // móveis; a imagem que falta neste aparelho continua vindo quando o cartão aparece.
    _conferindo: false,
    async conferirImagens(texto, feitos, lista = null) {
        if (this._conferindo || !texto || !navigator.onLine || dadosMoveis())
            return null;
        this._conferindo = true;
        const r = { lotes: 0, baixadas: 0 };
        try {
            const vistos = { ...((await BancoCartoes.ler("meta", "lotesConferidos").catch(() => null)) || {}) };
            // tudo conferido nesta versão dos lotes: nem baixa o índice
            if (Object.entries(feitos || {}).every(([id, h]) => vistos[id] === h))
                return r;
            lista = lista || await this.indice(texto);
            // lote que saiu do índice não tem o que conferir
            let saiu = false;
            Object.entries(feitos || {}).forEach(([id, h]) => { if (!lista.some((l) => l.id === id) && vistos[id] !== h) {
                vistos[id] = h;
                saiu = true;
            } });
            if (saiu)
                await BancoCartoes.gravar("meta", [["lotesConferidos", vistos]]);
            for (const l of lista) {
                if (!l.pasta || (feitos || {})[l.id] !== l.hash || vistos[l.id] === l.hash)
                    continue;
                const d = await this.baixar(l.pasta + l.arquivo, texto);
                if (!d || d.versao !== 2 || d.id !== l.id)
                    continue;
                for (const [id, nomes] of await this.imagensFaltando(d.imagens, true)) {
                    if (dadosMoveis() || !navigator.onLine)
                        return r;
                    await this.guardarImagem(nomes, id, texto, false);
                    r.baixadas++;
                    await new Promise((ok) => setTimeout(ok, 20)); // sem travar a tela durante o estudo
                }
                vistos[l.id] = l.hash;
                r.lotes++;
                await BancoCartoes.gravar("meta", [["lotesConferidos", vistos]]);
            }
            return r;
        }
        catch {
            return r;
        }
        finally {
            this._conferindo = false;
        }
    },
};
/* ============================================================
   FLASHCARDS — interface
   ============================================================ */
// o cartão é desenhado num shadow DOM: o CSS dos tipos de nota do Anki não vaza para o app (nem o do app para o cartão)
const CSS_CARTAO = `:host{display:block}
.card{font-family:${SANS};font-size:20px;line-height:1.45;text-align:center;color:${C.ink};background:transparent;padding:4px 2px;overflow-wrap:anywhere}
img{max-width:100%;height:auto;border-radius:6px;cursor:zoom-in} .cloze{font-weight:700;color:${C.card}}
hr#answer{border:none;border-top:1px solid ${C.line};margin:14px 0} a{color:${C.acento}}
table{margin:auto;border-collapse:collapse} td,th{border:1px solid ${C.line};padding:4px 6px}
details{margin-top:6px} summary{cursor:pointer;color:${C.ink2};font-size:.8em}
.anotacoes{margin-top:16px;padding:8px 11px;border-left:3px solid ${C.acento};background:rgba(255,255,255,.04);border-radius:4px;text-align:left;font-size:.85em}
.anotacoes-titulo{font-size:.75em;color:${C.ink2};margin-bottom:3px;letter-spacing:.02em}`;
// O CSS padrão dos tipos de nota do Anki (".card { color: black; background-color: white }") passa a seguir o tema
// escuro do app, em vez de um cartão branco sobre o fundo escuro; um CSS com outras cores fica como o baralho definiu.
function cssPadraoAnki(css) {
    return [...String(css || "").matchAll(/(^|[\s,}])\.card\s*\{([^}]*)\}/gi)].some((m) => /(^|[;\s{])color\s*:\s*(black|#000(000)?)\s*(;|$)/i.test(m[2]) && /background(-color)?\s*:\s*(white|#fff(fff)?)\s*(;|$)/i.test(m[2]));
}
const CSS_TEMA_ESCURO = `\n.card{color:${C.ink}!important;background-color:transparent!important} .cloze{color:${C.card}!important}`;
function HtmlCartao({ html, css, ampliar }) {
    const ref = useRef(null);
    useEffect(() => {
        const el = ref.current;
        if (!el)
            return;
        const raiz = el.shadowRoot || el.attachShadow({ mode: "open" });
        raiz.innerHTML = `<style>${CSS_CARTAO}\n${String(css || "").replace(/<\/style/gi, "")}${cssPadraoAnki(css) ? CSS_TEMA_ESCURO : ""}</style><div class="card nightMode night_mode">${prepararHtml(html)}</div>`;
        let vivo = true;
        raiz.querySelectorAll("img[data-nome]").forEach(async (img) => {
            const nome = decod(img.getAttribute("data-nome") || "");
            img.alt = nome;
            if (ampliar)
                img.addEventListener("click", () => img.src && ampliar(img.src));
            const u = nome ? await Cartoes.urlMidia(nome) : null;
            if (vivo && u)
                img.src = u;
        });
        return () => { vivo = false; };
    }, [html, css, ampliar]);
    return React.createElement("div", { ref: ref });
}
// oclusão de imagem: formas sobre a imagem (coordenadas relativas, de 0 a 1, ou em pixels nas versões antigas)
function OclusaoImagem({ o, ampliar }) {
    const [url, setUrl] = useState(null), [tam, setTam] = useState(null);
    useEffect(() => { let vivo = true; setUrl(null); Cartoes.urlMidia(o.src).then((u) => vivo && setUrl(u)); return () => { vivo = false; }; }, [o.src]);
    const num = (v) => Number(v) || 0;
    const relativas = o.formas.every((f) => ["left", "top", "width", "height", "rx", "ry"].every((k) => !(k in f.p) || num(f.p[k]) <= 1.5)
        && (!f.p.points || String(f.p.points).split(/[\s,]+/).every((x) => num(x) <= 1.5)));
    const vb = relativas ? "0 0 1 1" : tam ? `0 0 ${tam[0]} ${tam[1]}` : null;
    const formas = o.formas.filter((f) => f.n === o.alvo || f.p.oi === "1");
    return (React.createElement("div", { style: { position: "relative", display: "inline-block", maxWidth: "100%" } },
        url ? React.createElement("img", { src: url, alt: "", onClick: () => ampliar && ampliar(url), onLoad: (e) => setTam([e.target.naturalWidth, e.target.naturalHeight]), style: { display: "block", maxWidth: "100%", height: "auto", borderRadius: 6 } })
            : React.createElement("div", { style: { padding: 30, color: C.ink2, fontSize: 13 } }, o.src ? `Imagem ${o.src} ainda não disponível neste aparelho` : "Imagem ausente"),
        url && vb && React.createElement("svg", { viewBox: vb, preserveAspectRatio: "none", style: { position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "none" } }, formas.map((f, i) => {
            const ativo = f.n === o.alvo, revelado = ativo && o.lado === "verso";
            const estilo = { fill: revelado ? "none" : ativo ? "#FF8E8E" : "#FFEBA2", stroke: revelado ? "#E5675F" : "#212121",
                strokeWidth: revelado ? 2.5 : 1, vectorEffect: "non-scaling-stroke" };
            const p = f.p;
            if (f.forma === "rect")
                return React.createElement("rect", { key: i, x: num(p.left), y: num(p.top), width: num(p.width), height: num(p.height), style: estilo });
            if (f.forma === "ellipse")
                return React.createElement("ellipse", { key: i, cx: num(p.left) + num(p.rx), cy: num(p.top) + num(p.ry), rx: num(p.rx), ry: num(p.ry), style: estilo });
            if (f.forma === "polygon")
                return React.createElement("polygon", { key: i, points: String(p.points || ""), style: estilo });
            return null;
        }))));
}
function LadoCartao({ c, lado, ampliar }) {
    const r = useMemo(() => renderCartao(c.nota, c.modelo, c.ord, lado), [c, lado]);
    return (React.createElement(React.Fragment, null,
        r.oclusao && React.createElement("div", { style: { textAlign: "center", marginBottom: 8 } },
            React.createElement(OclusaoImagem, { o: r.oclusao, ampliar: ampliar })),
        r.html && React.createElement(HtmlCartao, { html: r.html, css: c.modelo && c.modelo.css, ampliar: ampliar })));
}
const fmtIntervalo = (ms) => {
    const m = ms / 60e3;
    if (m < 60)
        return `${Math.max(1, Math.round(m))} min`;
    if (m < 1440)
        return `${Math.round(m / 60)} h`;
    const d = m / 1440;
    if (d < 30)
        return `${Math.round(d)} d`;
    if (d < 365)
        return `${(d / 30).toFixed(d < 300 ? 1 : 0).replace(".", ",")} m`;
    return `${(d / 365).toFixed(1).replace(".", ",")} a`;
};
const BOTOES_RESPOSTA = { 1: C.red, 2: C.amber, 3: C.ok, 4: C.card };
// tela de revisão (cobre o app); filtro: função do cartão, ou null para todos
// Ordem da sessão (pedido do Renato, 16/12/2026): primeiro os cartões novos, com os reforços de poucos minutos dos
// próprios novos (passos de 1, 6, 10 min); só depois as revisões programadas. O reforço é adiantado em até 20 min para
// não intercalar revisões, mas nunca repete na hora o cartão que acabou de sair (aí entra uma revisão no meio).
// Cartão de revisão esquecido (reaprendendo) volta quando vence, entre as revisões, como no Anki.
function proximoCartao(f, agora, ultimo, cartaoDe) {
    const vence = (c) => cartaoDe(c).due.getTime();
    const outro = (l, evitarUltimo = false) => l.find((c) => c.id !== ultimo) || (evitarUltimo ? null : l[0]) || null;
    const jaVenceu = f.aprendendo.filter((c) => vence(c) <= agora);
    const reforcoDosNovos = f.aprendendo.filter((c) => cartaoDe(c).state === FSRSLIB.State.Learning && vence(c) <= agora + 20 * 60e3);
    return outro(jaVenceu) || outro(f.novos) || outro(reforcoDosNovos, true) || outro(f.revisoes)
        || outro(f.aprendendo.filter((c) => vence(c) <= agora + 20 * 60e3)) || null;
}
function TelaEstudo({ filtro, titulo, fechar, editar }) {
    const v = useCartoes(true);
    useEffect(() => { Cartoes.emSessao = true; return () => { Cartoes.emSessao = false; Cartoes._emit(); }; }, []);
    const [atual, setAtual] = useState(null), [verso, setVerso] = useState(false), [zoom, setZoom] = useState(null), [ocupado, setOcupado] = useState(false);
    const [ruim, setRuim] = useState(false), [avisoFb, setAvisoFb] = useState("");
    const inicio = useRef(Date.now()), ultimo = useRef(null), respondendo = useRef(false);
    useVoltar(true, () => (zoom ? setZoom(null) : fechar())); // voltar do celular: fecha a imagem ampliada, depois a sessão
    // nota editada ou apagada durante a revisão: o cartão na tela acompanha
    useEffect(() => {
        if (!atual)
            return;
        const c = Cartoes.cartoes().find((x) => x.id === atual.id);
        if (!c)
            setAtual(null);
        else if (c.nota !== atual.nota || c.modelo !== atual.modelo)
            setAtual(c);
    }, [v]);
    const escolher = useCallback(() => {
        const agora = Date.now();
        return proximoCartao(Cartoes.fila(filtro, agora), agora, ultimo.current, (c) => Cartoes.estado(c).card);
    }, [filtro]);
    const [tique2, setTique2] = useState(0);
    useEffect(() => { if (!atual) {
        setAtual(escolher());
        setVerso(false);
        setAvisoFb("");
        inicio.current = Date.now();
    } }, [v, atual, escolher, tique2]);
    const f = useMemo(() => Cartoes.fila(filtro, Date.now()), [v, filtro]);
    const contAprend = f.aprendendo.filter((c) => Cartoes.estado(c).card.due.getTime() <= Date.now() + 20 * 60e3).length;
    const previa = useMemo(() => (atual && verso ? Cartoes.previa(atual) : null), [atual, verso, v]);
    // a trava em ref vale já no mesmo toque (o estado só muda no próximo desenho): dois toques rápidos não respondem duas vezes
    const responder = useCallback(async (n) => {
        if (!atual || respondendo.current)
            return;
        respondendo.current = true;
        setOcupado(true);
        try {
            await Cartoes.responder(atual, n, Date.now() - inicio.current);
            ultimo.current = atual.id;
        }
        finally {
            respondendo.current = false;
            setOcupado(false);
            setAtual(null);
        }
    }, [atual]);
    const desfazer = useCallback(async () => {
        const id = await Cartoes.desfazer();
        if (!id)
            return;
        const c = Cartoes.cartoes().find((x) => x.id === id);
        if (c) {
            setAtual(c);
            setVerso(false);
            inicio.current = Date.now();
        }
    }, []);
    useEffect(() => {
        const k = (e) => {
            // digitando no editor (aberto por cima) ou num campo: as teclas não respondem o cartão
            if (e.target && (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || e.target.isContentEditable))
                return;
            if (document.querySelector('[aria-label="Editar nota"], [aria-label="Nova nota"], [aria-label="Cartão mal feito"]'))
                return;
            if (e.key === "Escape") {
                if (zoom)
                    setZoom(null);
                else
                    fechar();
                return;
            }
            if (!atual)
                return;
            if (!verso && (e.key === " " || e.key === "Enter")) {
                e.preventDefault();
                setVerso(true);
                return;
            }
            if (verso && (e.key === " " || e.key === "Enter")) {
                e.preventDefault();
                responder(3);
                return;
            }
            if (verso && /^[1-4]$/.test(e.key))
                responder(Number(e.key));
            if (e.key === "z" && (e.ctrlKey || e.metaKey))
                desfazer();
        };
        window.addEventListener("keydown", k);
        return () => window.removeEventListener("keydown", k);
    }, [atual, verso, responder, desfazer, fechar, zoom]);
    const proxAprend = !atual && f.aprendendo.length ? Math.min(...f.aprendendo.map((c) => Cartoes.estado(c).card.due.getTime())) : null;
    useEffect(() => {
        if (!proxAprend)
            return;
        const id = setTimeout(() => setTique2((x) => x + 1), Math.max(1000, proxAprend - Date.now() + 500));
        return () => clearTimeout(id);
    }, [proxAprend]);
    return (React.createElement("div", { role: "dialog", "aria-modal": "true", "aria-label": "Revis\u00E3o de flashcards", style: { position: "fixed", inset: 0, zIndex: 60, background: C.base,
            display: "flex", flexDirection: "column", fontFamily: SANS, color: C.ink } },
        React.createElement("div", { style: { display: "flex", alignItems: "center", gap: 10, padding: "10px 12px", borderBottom: `1px solid ${C.line}`, background: C.noite } },
            React.createElement("button", { "aria-label": "Fechar revis\u00E3o", onClick: fechar, style: { ...BOTAO2, padding: "5px 11px", borderColor: C.line, color: C.ink2 } }, "\u2715"),
            React.createElement("div", { style: { flex: 1, minWidth: 0 } },
                React.createElement("div", { style: { fontSize: 13.5, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" } }, titulo),
                React.createElement("div", { style: { fontSize: 12, marginTop: 2 } },
                    React.createElement("span", { style: { color: C.card } },
                        f.novos.length,
                        " novos"),
                    " \u00B7 ",
                    React.createElement("span", { style: { color: C.red } },
                        contAprend,
                        " aprendendo"),
                    " \u00B7",
                    " ",
                    React.createElement("span", { style: { color: C.ok } },
                        f.revisoes.length,
                        " revis\u00F5es"))),
            React.createElement("button", { "aria-label": "Desfazer \u00FAltima resposta", disabled: !Cartoes.podeDesfazer(), onClick: desfazer, style: { ...BOTAO2, padding: "5px 10px", fontSize: 12.5, opacity: Cartoes.podeDesfazer() ? 1 : 0.4 } }, "\u21B6"),
            atual && React.createElement("button", { onClick: () => editar(atual.nota), style: { ...BOTAO2, padding: "5px 10px", fontSize: 12.5 } }, "Editar")),
        React.createElement("div", { style: { flex: 1, overflowY: "auto", padding: "18px 14px" } },
            !atual && React.createElement("div", { style: { textAlign: "center", marginTop: 60 } },
                React.createElement("div", { style: { fontFamily: SERIF, fontSize: 20 } }, "Fim dos cart\u00F5es por agora"),
                React.createElement("div", { style: nota(10) }, proxAprend ? `Há cartões em aprendizado: o próximo volta às ${new Date(proxAprend).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}.`
                    : "Nada mais vence hoje neste conjunto."),
                React.createElement("button", { style: { ...BOTAO, marginTop: 18 }, onClick: fechar }, "Voltar")),
            atual && React.createElement(LadoCartao, { c: atual, lado: verso ? "verso" : "frente", ampliar: setZoom }),
            atual && React.createElement("div", { style: { ...nota(18), textAlign: "center" } }, atual.nota.baralho)),
        atual && React.createElement("div", { style: { padding: "10px 12px 18px", borderTop: `1px solid ${C.line}`, background: C.noite } },
            !verso ? React.createElement("button", { style: { ...BOTAO, width: "100%", padding: "14px" }, onClick: () => setVerso(true) }, "Mostrar resposta")
                : React.createElement("div", { style: { display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 6 } }, NOTAS_RESPOSTA.map(([n, r]) => (React.createElement("button", { key: n, disabled: ocupado, onClick: () => responder(n), "aria-label": `${r}, volta em ${previa ? fmtIntervalo(previa[n]) : ""}`, style: { ...BOTAO2, borderColor: BOTOES_RESPOSTA[n], color: BOTOES_RESPOSTA[n], padding: "9px 2px", lineHeight: 1.25 } },
                    React.createElement("span", { style: { display: "block", fontSize: 11.5, color: C.ink2, fontWeight: 400 } }, previa ? fmtIntervalo(previa[n]) : ""),
                    r)))),
            atual && verso && React.createElement("div", { style: { display: "flex", alignItems: "center", gap: 6, marginTop: 7 } },
                (() => {
                    const fb = (Cartoes.notas.get(atual.nota.id) || atual.nota).feedback, bom = fb && fb.nota === "bom";
                    const pilula = (ativo, cor) => ({ border: `1px solid ${ativo ? cor : C.line}`, background: ativo ? "rgba(255,255,255,0.06)" : "none", color: ativo ? cor : C.ink2,
                        borderRadius: 999, padding: "4px 10px", fontSize: 12, cursor: "pointer", fontFamily: SANS });
                    return React.createElement(React.Fragment, null,
                        React.createElement("button", { "aria-pressed": !!bom, "aria-label": "Marcar como bem feito", style: pilula(bom, C.ok), onClick: async () => { await Cartoes.avaliar(atual.nota, bom ? null : { nota: "bom" }); setAvisoFb(bom ? "" : "Marcado como bem feito."); } }, "\uD83D\uDC4D bem feito"),
                        React.createElement("button", { "aria-label": "Marcar como mal feito", style: pilula(fb && fb.nota === "ruim", C.red), onClick: () => setRuim(true) }, "\uD83D\uDC4E mal feito"));
                })(),
                React.createElement("span", { style: { flex: 1, fontSize: 11.5, color: C.ok, textAlign: "center" } }, avisoFb),
                React.createElement("button", { style: { border: "none", background: "none", color: C.ink3, fontSize: 11.5, cursor: "pointer", fontFamily: SANS }, onClick: async () => { await Cartoes.suspender(atual, true); setAtual(null); } }, "suspender"))),
        ruim && atual && React.createElement(AvaliacaoRuim, { nota: Cartoes.notas.get(atual.nota.id) || atual.nota, fechar: () => setRuim(false), salvo: (oculto) => { setRuim(false); setAvisoFb(oculto ? "" : "Avaliação salva."); if (oculto)
                setAtual(null); } }),
        zoom && React.createElement("div", { role: "dialog", "aria-label": "Imagem ampliada", onClick: () => setZoom(null), style: { position: "fixed", inset: 0, zIndex: 70, background: "rgba(0,0,0,0.92)",
                overflow: "auto", touchAction: "pinch-zoom", display: "flex", alignItems: "center", justifyContent: "center" } },
            React.createElement("img", { src: zoom, alt: "", style: { maxWidth: "none", width: "min(200vw, 2000px)", height: "auto" } }))));
}
// Editor de nota, feito para criar cartões em sequência: o tipo se escolhe com um toque, o baralho vem do último
// usado (ou de uma aula da semana), foto, galeria, imagem colada ou arrastada entram comprimidas, e Salvar (ou
// Ctrl+Enter) guarda, limpa os campos e volta o cursor para o primeiro, mantendo tipo, baralho e etiquetas.
const ultimoBaralho = () => lsGet("estudos:ultimo-baralho") || "Meus cartões";
const TIPOS_RAPIDOS = [["m_basico", "Básico"], ["m_invertido", "Frente e verso"], ["m_omissao", "Omissão"]];
const ROTULOS_CAMPO = { Frente: "Frente", Verso: "Verso", Texto: "Texto (com as omissões)", Extra: "Extra (opcional)" };
// cartão de lote editado no app: o reenvio manteve o texto do usuário e guardou a versão nova do Claude
function AvisoVersaoNova({ nota: n, fechar }) {
    const [ver, setVer] = useState(false);
    const usar = async () => {
        if (!window.confirm("Trocar frente e verso pela versão nova do Claude? O que você escreveu nesses campos se perde (Minhas anotações ficam)."))
            return;
        const x = Cartoes.notas.get(n.id) || n, campos = [...(x.campos || [])];
        campos[0] = x.loteNovo.frente;
        campos[1] = x.loteNovo.verso;
        const novo = { ...x, campos, loteHash: x.loteNovo.hash };
        delete novo.loteNovo;
        await Cartoes.salvarNotas([novo]);
        fechar();
    };
    return (React.createElement("div", { style: { ...CARTAO, borderColor: C.acentoBorda, marginBottom: 10, padding: "10px 12px" } },
        React.createElement("div", { style: { fontSize: 13 } },
            "O Claude mandou uma vers\u00E3o nova deste cart\u00E3o em ",
            new Date(n.loteNovo.em).toLocaleDateString("pt-BR"),
            ". Ficou o texto que voc\u00EA editou."),
        React.createElement("div", { style: { display: "flex", gap: 8, marginTop: 8 } },
            React.createElement("button", { style: { ...BOTAO2, padding: "6px 11px", fontSize: 12.5 }, onClick: () => setVer(!ver) }, ver ? "Esconder" : "Ver a versão nova"),
            React.createElement("button", { style: { ...BOTAO, padding: "6px 11px", fontSize: 12.5 }, onClick: usar }, "Usar a vers\u00E3o nova")),
        ver && React.createElement("div", { style: { marginTop: 10, fontSize: 13 } },
            React.createElement("div", { style: { color: C.ink2, fontSize: 11.5 } }, "Frente"),
            React.createElement(HtmlCartao, { html: n.loteNovo.frente, css: "" }),
            React.createElement("div", { style: { color: C.ink2, fontSize: 11.5, marginTop: 6 } }, "Verso"),
            React.createElement(HtmlCartao, { html: n.loteNovo.verso, css: "" }))));
}
function EditorNota({ nota: original, fechar, sugestoes = [] }) {
    const [modeloId, setModeloId] = useState(original ? original.modelo : lsGet("estudos:ultimo-modelo") || "m_basico");
    const modelo = Cartoes.modelos.get(modeloId) || MODELOS_APP.m_basico;
    const [baralho, setBaralho] = useState(original ? original.baralho : ultimoBaralho());
    const [tags, setTags] = useState(original ? (original.tags || []).join(" ") : "");
    const [msg, setMsg] = useState(null), [foco, setFoco] = useState(0), [salvando, setSalvando] = useState(false);
    const [mais, setMais] = useState(false), [previa, setPrevia] = useState(false), [, setDigitado] = useState(0);
    const [criados, setCriados] = useState([]);
    const campos = useRef([]), galeria = useRef(null), camera = useRef(null), rascunho = useRef(null);
    // tocado: algo foi digitado ou alterado (para perguntar antes de fechar); salvandoRef: trava imediata contra salvar duas vezes
    const tocado = useRef(false), salvandoRef = useRef(false), frentes = useRef(null);
    const baralhos = useMemo(() => [...new Set([...Cartoes.notas.values()].filter((n) => !n.apagada).map((n) => n.baralho).filter(Boolean))].sort(), []);
    const outrosTipos = useMemo(() => [...Cartoes.modelos.values()].filter((m) => !MODELOS_APP[m.id] && !ehOclusao(m)), []);
    // Campos: ao abrir, os da nota editada; ao trocar de tipo, o que já foi digitado passa para o campo de mesma posição.
    // As imagens aparecem pelo endereço local e, ao salvar, voltam a ser citadas pelo nome do arquivo.
    useEffect(() => {
        modelo.campos.forEach((_, i) => {
            const el = campos.current[i];
            if (!el)
                return;
            const v = rascunho.current ? rascunho.current[i] : original && original.modelo === modelo.id ? original.campos[i] : "";
            el.innerHTML = prepararHtml(v || "");
            el.querySelectorAll("img[data-nome]").forEach(async (img) => { const u = await Cartoes.urlMidia(decod(img.dataset.nome)); if (u)
                img.src = u; });
        });
        rascunho.current = null;
        const el = campos.current[0];
        if (el && !original) {
            el.focus();
            const r = document.createRange();
            r.selectNodeContents(el);
            r.collapse(false);
            const sel = window.getSelection();
            sel.removeAllRanges();
            sel.addRange(r);
        }
    }, [modeloId]);
    const serializar = (el) => el.innerHTML.replace(/<img([^>]*?)>/gi, (tag) => {
        const n = (tag.match(/data-nome=["']([^"']+)/i) || [])[1];
        return n ? `<img src="${n}">` : tag.replace(/\ssrc=["']blob:[^"']*["']/i, "");
    }).replace(/<div><br><\/div>/g, "<br>").trim();
    const valores = () => modelo.campos.map((_, i) => (campos.current[i] ? serializar(campos.current[i]) : ""));
    const temConteudo = () => valores().some((v) => !campoVazio(v));
    // ao trocar de tipo, o que foi digitado passa para os campos de mesma posição; "primeiro" leva um campo para o início
    const trocarTipo = (id, primeiro = 0) => {
        if (id === modeloId)
            return;
        const vs = valores();
        rascunho.current = primeiro ? [vs[primeiro], ...vs.filter((_, k) => k !== primeiro)] : vs;
        tocado.current = true;
        setModeloId(id);
    };
    const inserir = (html) => { const el = campos.current[foco] || campos.current[0]; if (!el)
        return; el.focus(); document.execCommand("insertHTML", false, html); };
    const addImagens = async (files) => {
        for (const f of files) {
            if (!/^image\//.test(f.type || tipoPeloNome(f.name)))
                continue;
            try {
                setMsg({ t: "Comprimindo " + f.name + "…" });
                const nome = await Cartoes.nomeLivre(f.name || "imagem.png"), b = await comprimirImagem(f);
                await Cartoes.guardarMidia(nome, b);
                const u = await Cartoes.urlMidia(nome);
                inserir(`<img data-nome="${nome}" src="${u}">`);
                tocado.current = true;
                setMsg({ t: `${nome}: ${fmtTam(f.size)} → ${fmtTam(b.size)}` });
                setDigitado((x) => x + 1);
            }
            catch (e) {
                setMsg({ t: "Não foi possível usar a imagem: " + e.message, erro: true });
            }
        }
    };
    // colar: imagem entra como imagem; texto entra sem a formatação de onde veio
    const colar = (e) => {
        const fs = [...(e.clipboardData.files || [])].filter((f) => /^image\//.test(f.type));
        if (fs.length) {
            e.preventDefault();
            addImagens(fs);
            return;
        }
        const txt = e.clipboardData.getData("text/plain");
        if (txt) {
            e.preventDefault();
            document.execCommand("insertText", false, txt);
        }
    };
    const soltar = (e) => { const fs = [...(e.dataTransfer.files || [])]; if (fs.length) {
        e.preventDefault();
        addImagens(fs);
    } };
    // omissão: envolve o trecho selecionado ({{c1::trecho}}); "mesma" repete o número (vira o mesmo cartão).
    // No tipo Básico, o primeiro toque já transforma a nota em Omissão.
    const omitir = (mesma = false) => {
        const el = campos.current[foco] || campos.current[0];
        if (!el)
            return;
        const nums = numerosOmissao(campos.current.map((x) => (x ? x.innerHTML : "")).join(" "));
        const n = mesma && nums.length ? Math.max(...nums) : Math.max(0, ...nums) + 1;
        const sel = window.getSelection(), txt = String(sel || "");
        el.focus();
        document.execCommand("insertText", false, `{{c${n}::${txt}}}`);
        if (!txt && sel && sel.modify) {
            sel.modify("move", "backward", "character");
            sel.modify("move", "backward", "character");
        }
        tocado.current = true;
        // no Básico vira Omissão; o campo onde o trecho foi marcado passa a ser o texto principal
        if (modelo.tipo !== 1)
            trocarTipo("m_omissao", campos.current.indexOf(el) > 0 ? campos.current.indexOf(el) : 0);
    };
    const salvar = async () => {
        if (salvandoRef.current)
            return;
        const vs = valores();
        if (campoVazio(vs[0])) {
            setMsg({ t: `Preencha “${ROTULOS_CAMPO[modelo.campos[0]] || modelo.campos[0]}”.`, erro: true });
            return;
        }
        if (modelo.tipo === 1 && !numerosOmissao(modelo.id === "m_omissao" ? vs[0] : vs.join(" ")).length && !vs.some((x) => /image-occlusion/.test(x))) {
            setMsg({ t: "Marque ao menos um trecho com o botão [...].", erro: true });
            return;
        }
        const b = baralho.trim() || "Meus cartões", frente = normal(semHtml(vs[0]));
        // nota repetida no mesmo baralho (como o Anki avisa); o índice das frentes é montado uma vez por editor aberto
        if (!frentes.current) {
            frentes.current = new Set();
            Cartoes.notas.forEach((n) => { if (!n.apagada)
                frentes.current.add(n.baralho + "\u0000" + normal(semHtml(n.campos[0]))); });
        }
        if (!original && frente && frentes.current.has(b + "\u0000" + frente)
            && !window.confirm("Já existe uma nota com esta frente neste baralho. Salvar mesmo assim?"))
            return;
        salvandoRef.current = true;
        setSalvando(true);
        try {
            // o tipo e o baralho lembrados para o próximo cartão novo vêm só de cartões criados (editar não muda)
            if (!original) {
                lsSet("estudos:ultimo-baralho", b);
                lsSet("estudos:ultimo-modelo", modelo.id);
            }
            const tg = tags.split(/\s+/).filter(Boolean);
            const nova = original ? { ...original, campos: vs, baralho: b, tags: tg }
                : { id: novoId("n"), modelo: modelo.id, campos: vs, baralho: b, tags: tg, criadaEm: Date.now(), origem: "app", base: {} };
            await Cartoes.salvarNotas([nova]);
            frentes.current.add(b + "\u0000" + frente);
            tocado.current = false;
            if (original) {
                fechar();
                return;
            }
            setCriados((l) => [...l, nova.id]);
            setMsg({ t: "Salvo.", desfazer: nova.id });
            setPrevia(false);
            campos.current.forEach((el) => { if (el)
                el.innerHTML = ""; });
            const el = campos.current[0];
            if (el)
                el.focus();
            setFoco(0);
            setDigitado((x) => x + 1);
        }
        finally {
            salvandoRef.current = false;
            setSalvando(false);
        }
    };
    const desfazerCriacao = async (id) => {
        const n = Cartoes.notas.get(id);
        if (!n)
            return;
        await Cartoes.salvarNotas([{ ...n, apagada: true }]);
        setCriados((l) => l.filter((x) => x !== id));
        setMsg({ t: "Cartão desfeito." });
    };
    const sair = () => {
        if (tocado.current && (original || temConteudo()) && !window.confirm(original ? "Descartar as alterações?" : "Descartar o que foi digitado?"))
            return;
        fechar();
    };
    useVoltar(true, sair); // voltar do celular: como o ✕ (pergunta antes de descartar o que foi digitado)
    const apagar = async () => {
        if (!original || !window.confirm("Apagar esta nota e os cartões dela? O histórico de revisões continua guardado."))
            return;
        await Cartoes.salvarNotas([{ ...original, apagada: true }]);
        fechar();
    };
    const teclas = (e) => {
        if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
            e.preventDefault();
            salvar();
        }
        else if ((e.ctrlKey || e.metaKey) && e.shiftKey && (e.key === "C" || e.key === "c")) {
            e.preventDefault();
            omitir(e.altKey);
        }
        else if (e.key === "Escape") {
            e.preventDefault();
            sair();
        }
    };
    // prévia com o que está nos campos (primeiro cartão da nota)
    let previaCartao = null;
    if (previa) {
        const temp = { id: "previa", modelo: modelo.id, campos: valores(), baralho, tags: [], base: {} };
        const ords = ordsDaNota(temp, modelo);
        if (ords.length)
            previaCartao = { c: { id: "previa:" + ords[0], nota: temp, ord: ords[0], modelo }, n: ords.length };
    }
    const campoEstilo = { ...CAMPO, minHeight: 70, lineHeight: 1.45, outline: "none", overflowWrap: "anywhere" };
    const ferramenta = { ...BOTAO2, padding: "7px 11px", fontSize: 12.5 };
    const semFoco = (e) => e.preventDefault(); // botões da barra não tiram o cursor do campo
    const segmento = (ativo) => ({ flex: 1, padding: "8px 4px", fontSize: 12.5, fontFamily: SANS, cursor: "pointer", border: `1px solid ${ativo ? C.acento : C.line}`,
        background: ativo ? C.acento : "transparent", color: ativo ? C.noite : C.ink2, fontWeight: ativo ? 650 : 450, borderRadius: 8 });
    return (React.createElement("div", { role: "dialog", "aria-modal": "true", "aria-label": original ? "Editar nota" : "Nova nota", onKeyDown: teclas, style: { position: "fixed", inset: 0, zIndex: 65, background: C.base, overflowY: "auto", fontFamily: SANS, color: C.ink, padding: "12px 14px 40px" } },
        React.createElement("div", { style: { display: "flex", alignItems: "center", gap: 10, marginBottom: 12 } },
            React.createElement("button", { "aria-label": "Fechar editor", onClick: sair, style: { ...BOTAO2, padding: "5px 11px", borderColor: C.line, color: C.ink2 } }, "\u2715"),
            React.createElement("span", { style: { fontFamily: SERIF, fontSize: 18, flex: 1 } },
                original ? "Editar nota" : "Novo cartão",
                criados.length > 0 && React.createElement("span", { style: { fontFamily: SANS, fontSize: 12, color: C.ink2 } },
                    " \u00B7 ",
                    criados.length,
                    " criados")),
            React.createElement("button", { disabled: salvando, style: BOTAO, onClick: salvar, title: "Ctrl+Enter" }, salvando ? "Salvando…" : "Salvar")),
        original && original.loteNovo && React.createElement(AvisoVersaoNova, { nota: original, fechar: fechar }),
        original && original.feedback && React.createElement("div", { style: { ...nota(0), marginBottom: 8 } },
            "Sua avalia\u00E7\u00E3o: ",
            original.feedback.nota === "ruim" ? "👎 mal feito" : "👍 bem feito",
            original.feedback.motivos && original.feedback.motivos.length ? ` (${original.feedback.motivos.join(", ")})` : "",
            original.feedback.nota === "ruim" && original.feedback.ocultar && !original.feedback.corrigido ? " · oculto" : "",
            ".",
            " ",
            React.createElement("button", { style: { border: "none", background: "none", color: C.acento, fontSize: 12, cursor: "pointer", padding: 0, fontFamily: SANS }, onClick: async () => { await Cartoes.avaliar(original, null, original.feedback.nota === "ruim" && original.feedback.ocultar ? false : undefined); fechar(); } }, "desfazer avalia\u00E7\u00E3o")),
        original ? React.createElement("div", { style: { fontSize: 12, color: C.ink2 } },
            "Tipo: ",
            modelo.nome)
            : React.createElement("div", { role: "radiogroup", "aria-label": "Tipo de nota", style: { display: "flex", gap: 6 } },
                TIPOS_RAPIDOS.map(([id, nome]) => React.createElement("button", { key: id, role: "radio", "aria-checked": modeloId === id, onMouseDown: semFoco, onClick: () => trocarTipo(id), style: segmento(modeloId === id) }, nome)),
                outrosTipos.length > 0 && React.createElement("select", { "aria-label": "Outros tipos de nota", value: MODELOS_APP[modeloId] ? "" : modeloId, onChange: (e) => e.target.value && trocarTipo(e.target.value), style: { ...segmento(!MODELOS_APP[modeloId]), flex: "0 0 auto", maxWidth: 110 } },
                    React.createElement("option", { value: "" }, "Outros\u2026"),
                    outrosTipos.map((m) => React.createElement("option", { key: m.id, value: m.id }, m.nome)))),
        React.createElement("div", { style: { display: "flex", gap: 7, margin: "12px 0 2px", flexWrap: "wrap" } },
            React.createElement("button", { style: ferramenta, onMouseDown: semFoco, onClick: () => camera.current.click() }, "Foto"),
            React.createElement("button", { style: ferramenta, onMouseDown: semFoco, onClick: () => galeria.current.click() }, "Galeria"),
            React.createElement("input", { ref: camera, type: "file", accept: "image/*", capture: "environment", style: { display: "none" }, onChange: (e) => { const fs = [...e.target.files]; e.target.value = ""; addImagens(fs); } }),
            React.createElement("input", { ref: galeria, type: "file", accept: "image/*", multiple: true, style: { display: "none" }, onChange: (e) => { const fs = [...e.target.files]; e.target.value = ""; addImagens(fs); } }),
            React.createElement("button", { style: ferramenta, onMouseDown: semFoco, onClick: () => omitir(false), title: "Ctrl+Shift+C" }, "[...] omitir"),
            modelo.tipo === 1 && React.createElement("button", { style: ferramenta, onMouseDown: semFoco, onClick: () => omitir(true), title: "Ctrl+Shift+Alt+C" }, "[...] mesmo cart\u00E3o"),
            React.createElement("button", { "aria-label": "Negrito", style: ferramenta, onMouseDown: semFoco, onClick: () => document.execCommand("bold") },
                React.createElement("b", null, "N")),
            React.createElement("button", { "aria-label": "It\u00E1lico", style: ferramenta, onMouseDown: semFoco, onClick: () => document.execCommand("italic") },
                React.createElement("i", null, "I"))),
        modelo.tipo === 1 && React.createElement("div", { style: nota(4) }, "Selecione o trecho e toque em [...]. Cada n\u00FAmero vira um cart\u00E3o; \u201Cmesmo cart\u00E3o\u201D esconde mais um trecho no mesmo."),
        ehOclusao(modelo) && React.createElement("div", { style: nota(6, C.amber) }, "Oclus\u00E3o de imagem: o app mostra e revisa, mas as formas s\u00F3 podem ser editadas no Anki."),
        modelo.campos.map((nome, i) => (React.createElement("div", { key: modelo.id + i, style: { marginTop: 10 } },
            React.createElement("label", { style: rotulo }, ROTULOS_CAMPO[nome] || nome),
            React.createElement("div", { ref: (el) => { campos.current[i] = el; }, contentEditable: true, suppressContentEditableWarning: true, role: "textbox", "aria-multiline": "true", "aria-label": nome, onFocus: () => setFoco(i), onPaste: colar, onDrop: soltar, onInput: () => { tocado.current = true; setDigitado((x) => x + 1); }, style: { ...campoEstilo, marginTop: 5 } })))),
        React.createElement("label", { style: { ...rotulo, marginTop: 12 } }, "Baralho"),
        sugestoes.length > 0 && React.createElement("div", { style: { display: "flex", gap: 6, flexWrap: "wrap", marginTop: 6 } }, sugestoes.map((sg) => React.createElement("button", { key: sg.baralho, onMouseDown: semFoco, onClick: () => { tocado.current = true; setBaralho(sg.baralho); }, title: sg.baralho, style: { ...ferramenta, padding: "5px 10px", fontSize: 12, maxWidth: "100%", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap",
                ...(baralho === sg.baralho ? { background: C.acento, color: C.noite, borderColor: C.acento } : {}) } }, sg.rotulo))),
        React.createElement("input", { list: "lista-baralhos", "aria-label": "Baralho", style: { ...CAMPO, marginTop: 6 }, value: baralho, onChange: (e) => { tocado.current = true; setBaralho(e.target.value); } }),
        React.createElement("datalist", { id: "lista-baralhos" }, baralhos.map((b) => React.createElement("option", { key: b, value: b }))),
        React.createElement("div", { style: { display: "flex", gap: 12, marginTop: 10 } },
            React.createElement("button", { style: { border: "none", background: "none", color: C.ink2, fontSize: 12.5, cursor: "pointer", padding: 0, fontFamily: SANS }, onClick: () => setMais((x) => !x) },
                mais ? "▾" : "▸",
                " Etiquetas",
                tags.trim() ? `: ${tags.trim()}` : ""),
            React.createElement("button", { style: { border: "none", background: "none", color: C.ink2, fontSize: 12.5, cursor: "pointer", padding: 0, fontFamily: SANS }, onClick: () => setPrevia((x) => !x) },
                previa ? "▾" : "▸",
                " Pr\u00E9via")),
        mais && React.createElement("input", { "aria-label": "Etiquetas", placeholder: "separadas por espa\u00E7o", style: { ...CAMPO, marginTop: 6 }, value: tags, onChange: (e) => { tocado.current = true; setTags(e.target.value); } }),
        previa && React.createElement("div", { style: { ...CARTAO, marginTop: 8 } }, !previaCartao ? React.createElement("div", { style: nota(0) },
            "Ainda n\u00E3o h\u00E1 cart\u00E3o: preencha a frente",
            modelo.tipo === 1 ? " e marque um trecho com [...]" : "",
            ".") : React.createElement(React.Fragment, null,
            React.createElement("div", { style: { fontSize: 11.5, color: C.ink2, marginBottom: 6 } },
                "Frente",
                previaCartao.n > 1 ? ` (cartão 1 de ${previaCartao.n})` : ""),
            React.createElement(LadoCartao, { c: previaCartao.c, lado: "frente" }),
            React.createElement("div", { style: { fontSize: 11.5, color: C.ink2, margin: "12px 0 6px", borderTop: `1px solid ${C.line}`, paddingTop: 8 } }, "Verso"),
            React.createElement(LadoCartao, { c: previaCartao.c, lado: "verso" }))),
        msg && React.createElement("div", { role: "status", style: { ...nota(10), color: msg.erro ? C.red : C.acento } },
            msg.t,
            msg.desfazer && React.createElement("button", { onClick: () => desfazerCriacao(msg.desfazer), style: { marginLeft: 10, border: "none", background: "none", color: C.ink2,
                    textDecoration: "underline", cursor: "pointer", fontSize: 12.5, fontFamily: SANS, padding: 0 } }, "desfazer")),
        original && React.createElement("button", { style: { ...BOTAO2, marginTop: 20, width: "100%", color: C.red, borderColor: C.red }, onClick: apagar }, "Apagar nota")));
}
// busca e edição
function Navegador({ editar }) {
    const v = useCartoes();
    const [q, setQ] = useState(""), [b, setB] = useState("");
    const baralhos = useMemo(() => [...new Set([...Cartoes.notas.values()].filter((n) => !n.apagada).map((n) => n.baralho))].sort(), [v]);
    const lista = useMemo(() => {
        const t = normal(q), out = [];
        for (const n of Cartoes.notas.values()) {
            if (n.apagada || (b && n.baralho !== b))
                continue;
            if (t && !normal(semHtml(n.campos.join(" ")) + " " + (n.tags || []).join(" ")).includes(t))
                continue;
            out.push(n);
            if (out.length >= 100)
                break;
        }
        return out;
    }, [q, b, v]);
    return (React.createElement("div", null,
        React.createElement("input", { "aria-label": "Buscar notas", placeholder: "Buscar no texto ou nas etiquetas", style: CAMPO, value: q, onChange: (e) => setQ(e.target.value) }),
        React.createElement("select", { "aria-label": "Filtrar por baralho", style: { ...CAMPO, marginTop: 7 }, value: b, onChange: (e) => setB(e.target.value) },
            React.createElement("option", { value: "" }, "Todos os baralhos"),
            baralhos.map((x) => React.createElement("option", { key: x, value: x }, x))),
        React.createElement("div", { style: nota(7) }, lista.length >= 100 ? "Mostrando as 100 primeiras" : `${lista.length} notas`),
        lista.map((n) => {
            const m = Cartoes.modelos.get(n.modelo), ords = ordsDaNota(n, m), est = ords.map((o) => Cartoes.estado({ id: n.id + ":" + o, nota: n, ord: o, modelo: m }));
            const prox = est.filter((e) => e.card.state !== FSRSLIB.State.New && !e.suspenso).map((e) => e.card.due.getTime());
            return (React.createElement("button", { key: n.id, onClick: () => editar(n), style: { display: "block", width: "100%", textAlign: "left", background: C.surface, border: "none",
                    borderRadius: 10, padding: "9px 11px", marginTop: 6, cursor: "pointer", color: C.ink, fontFamily: SANS } },
                React.createElement("div", { style: { fontSize: 13.5, lineHeight: 1.35, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" } }, semHtml(n.campos[0]) || (/<img/i.test(n.campos.join("")) ? "[imagem]" : "(vazio)")),
                React.createElement("div", { style: { fontSize: 11.5, color: C.ink2, marginTop: 3 } },
                    n.baralho,
                    " \u00B7 ",
                    ords.length,
                    " ",
                    ords.length === 1 ? "cartão" : "cartões",
                    prox.length ? ` · próxima ${fmtCurto(diaDeEstudo(Math.min(...prox)))}` : est.length && est.every((e) => e.suspenso) ? " · suspensa" : " · nova")));
        })));
}
// árvore de baralhos ("A::B::C") com contagens somadas dos subbaralhos
function arvoreBaralhos(porBaralho) {
    const raiz = { nome: "", filhos: new Map(), vencidos: 0, novos: 0, total: 0 };
    porBaralho.forEach((c, nome) => {
        let no = raiz, caminho = [];
        nome.split("::").forEach((parte) => {
            caminho.push(parte);
            if (!no.filhos.has(parte))
                no.filhos.set(parte, { nome: caminho.join("::"), rotulo: parte, filhos: new Map(), vencidos: 0, novos: 0, total: 0 });
            no = no.filhos.get(parte);
            no.vencidos += c.vencidos;
            no.novos += c.novos;
            no.total += c.total;
        });
    });
    return raiz;
}
function NoBaralho({ no, nivel, estudar, abertos, alternar }) {
    const filhos = [...no.filhos.values()].sort((a, b) => a.rotulo.localeCompare(b.rotulo, "pt-BR", { numeric: true }));
    const aberto = abertos.has(no.nome);
    return (React.createElement(React.Fragment, null,
        React.createElement("div", { style: { display: "flex", alignItems: "center", gap: 6, minHeight: 44, paddingLeft: nivel * 14, borderTop: `1px solid ${C.line}` } },
            React.createElement("button", { "aria-label": filhos.length ? (aberto ? "Recolher" : "Expandir") : undefined, onClick: () => filhos.length && alternar(no.nome), style: { width: 36, minHeight: 44, border: "none", background: "none", color: C.ink2, cursor: filhos.length ? "pointer" : "default", padding: 0, fontSize: 13 } }, filhos.length ? (aberto ? "▾" : "▸") : ""),
            React.createElement("button", { onClick: () => estudar(no.nome), style: { flex: 1, minWidth: 0, textAlign: "left", border: "none", background: "none", color: C.ink,
                    cursor: "pointer", fontFamily: SANS, fontSize: 13.5, padding: 0, minHeight: 44, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" } }, no.rotulo),
            React.createElement("span", { style: { fontSize: 12, color: no.vencidos ? C.ok : C.ink3, minWidth: 34, textAlign: "right" } }, no.vencidos),
            React.createElement("span", { style: { fontSize: 12, color: no.novos ? C.card : C.ink3, minWidth: 34, textAlign: "right" } }, no.novos)),
        aberto && filhos.map((f) => React.createElement(NoBaralho, { key: f.nome, no: f, nivel: nivel + 1, estudar: estudar, abertos: abertos, alternar: alternar }))));
}
const doBaralho = (nome) => (c) => c.nota.baralho === nome || String(c.nota.baralho).startsWith(nome + "::");
function ImportarAnki({ concluido }) {
    const [msg, setMsg] = useState(""), [lido, setLido] = useState(null), [ocupado, setOcupado] = useState(false);
    const arquivo = useRef(null);
    const ler = async (f) => {
        setOcupado(true);
        setLido(null);
        try {
            setLido(await importarAnki(f, setMsg));
            setMsg("");
        }
        catch (e) {
            setMsg("Não foi possível ler: " + (e.message || e));
        }
        finally {
            setOcupado(false);
        }
    };
    const gravar = async () => {
        setOcupado(true);
        try {
            if (navigator.storage && navigator.storage.persist)
                navigator.storage.persist().catch(() => { });
            const r = await gravarImportacao(lido, setMsg);
            const total = (await BancoCartoes.todos("midia").catch(() => [])).reduce((a, [, m]) => a + (m.tam || 0), 0);
            setMsg(`Importado: ${lido.notas.length} notas, ${lido.midias.length} imagens (${fmtTam(r.antes)} → ${fmtTam(r.depois)} depois da compressão).` +
                (total > 700 * 1048576 ? ` Atenção: as imagens somam ${fmtTam(total)}; o plano gratuito do Firebase guarda 1 GiB no total.` : ""));
            setLido(null);
            concluido();
        }
        catch (e) {
            setMsg("Falha ao gravar: " + (e.message || e));
        }
        finally {
            setOcupado(false);
        }
    };
    const nCartoes = lido ? lido.notas.reduce((a, n) => a + Object.keys(n.base).length, 0) : 0;
    const jaTem = lido ? lido.notas.filter((n) => Cartoes.notas.has(n.id)).length : 0;
    return (React.createElement("div", null,
        React.createElement("div", { style: nota(0) }, "No AnkiDroid: menu \u22EE \u203A Exportar \u203A \u201CCole\u00E7\u00E3o do Anki (.colpkg)\u201D, com \u201Cincluir m\u00EDdia\u201D. Tamb\u00E9m aceita um baralho (.apkg). O estado de mem\u00F3ria de cada cart\u00E3o vem junto (com o FSRS do Anki, ou calculado pelo hist\u00F3rico de revis\u00F5es)."),
        React.createElement("button", { disabled: ocupado, style: { ...BOTAO2, marginTop: 9 }, onClick: () => arquivo.current.click() }, "Escolher arquivo do Anki"),
        React.createElement("input", { ref: arquivo, type: "file", accept: ".colpkg,.apkg,.anki2,.anki21,application/zip,application/octet-stream", style: { display: "none" }, onChange: (e) => { const f = e.target.files[0]; e.target.value = ""; if (f)
                ler(f); } }),
        msg && React.createElement("div", { style: { ...nota(8), color: /Não|Falha|Atenção/.test(msg) ? (/Atenção/.test(msg) ? C.amber : C.red) : C.acento } }, msg),
        lido && React.createElement("div", { style: { marginTop: 10 } },
            React.createElement(Aviso, { cor: C.card, fundo: C.noite },
                lido.notas.length,
                " notas, ",
                nCartoes,
                " cart\u00F5es, ",
                lido.modelos.length,
                " tipos de nota, ",
                lido.midias.length,
                " imagens.",
                lido.semFsrs > 0 && React.createElement(React.Fragment, null,
                    " ",
                    lido.semFsrs,
                    " cart\u00F5es sem FSRS no Anki: estado calculado pelo hist\u00F3rico."),
                lido.faltando > 0 && React.createElement("span", { style: { color: C.amber } },
                    " ",
                    lido.faltando,
                    " imagens citadas n\u00E3o est\u00E3o no pacote (exporte com m\u00EDdia)."),
                jaTem > 0 && React.createElement("span", { style: { color: C.amber } },
                    " ",
                    jaTem,
                    " notas j\u00E1 existem aqui e ser\u00E3o substitu\u00EDdas pela vers\u00E3o do arquivo (as revis\u00F5es feitas no app continuam valendo depois do estado importado).")),
            React.createElement("button", { disabled: ocupado, style: { ...BOTAO, marginTop: 9, width: "100%" }, onClick: gravar }, ocupado ? "Gravando…" : "Importar para o app"))));
}
// cartões prontos (ex.: montados pelo Claude): texto + imagens, com as imagens citadas pelo nome original do arquivo
function ImportarTexto({ concluido }) {
    const [texto, setTexto] = useState(""), [baralho, setBaralho] = useState(ultimoBaralho()), [imgs, setImgs] = useState([]), [msg, setMsg] = useState("");
    const arqTexto = useRef(null), arqImg = useRef(null);
    const cartoes = useMemo(() => lerCartoesTexto(texto), [texto]);
    const citadas = useMemo(() => new Set(cartoes.flatMap((c) => [...imagensDoHtml(c.frente), ...imagensDoHtml(c.verso)])), [cartoes]);
    const faltam = [...citadas].filter((n) => !imgs.some((f) => f.name === n));
    const importar = async () => {
        try {
            for (let i = 0; i < imgs.length; i++) {
                setMsg(`Comprimindo imagens ${i + 1} de ${imgs.length}…`);
                await Cartoes.guardarMidia(imgs[i].name, await comprimirImagem(imgs[i]));
            }
            const agora = Date.now(), b = baralho.trim() || "Meus cartões";
            await Cartoes.salvarNotas(cartoes.map((c, i) => ({ id: novoId("n"), modelo: numerosOmissao(c.frente).length ? "m_omissao" : "m_basico",
                campos: [c.frente, c.verso], baralho: c.baralho || b, tags: c.tags, criadaEm: agora + i, origem: "texto", base: {} })));
            lsSet("estudos:ultimo-baralho", b);
            setMsg(`${cartoes.length} notas importadas.`);
            setTexto("");
            setImgs([]);
            concluido();
        }
        catch (e) {
            setMsg("Falha: " + (e.message || e));
        }
    };
    return (React.createElement("div", null,
        React.createElement("div", { style: nota(0) },
            "Uma nota por linha: frente, TAB, verso (e etiquetas, opcional), ou JSON com frente, verso, baralho e tags. Imagens: ",
            "<img src=\"nome-do-arquivo.jpg\">",
            " no texto e os arquivos com o mesmo nome escolhidos abaixo. Texto com ",
            "{{c1::…}}",
            " vira omiss\u00E3o de palavras."),
        React.createElement("div", { style: { display: "flex", gap: 7, marginTop: 9, flexWrap: "wrap" } },
            React.createElement("button", { style: BOTAO2, onClick: () => arqTexto.current.click() }, "Arquivo de texto"),
            React.createElement("button", { style: BOTAO2, onClick: () => arqImg.current.click() },
                "Imagens",
                imgs.length ? ` (${imgs.length})` : "")),
        React.createElement("input", { ref: arqTexto, type: "file", accept: ".txt,.tsv,.csv,.json,text/plain,application/json", style: { display: "none" }, onChange: async (e) => { const f = e.target.files[0]; e.target.value = ""; if (f)
                setTexto(await f.text()); } }),
        React.createElement("input", { ref: arqImg, type: "file", accept: "image/*", multiple: true, style: { display: "none" }, onChange: (e) => { const fs = [...e.target.files]; e.target.value = ""; setImgs((a) => [...a.filter((x) => !fs.some((f) => f.name === x.name)), ...fs]); } }),
        React.createElement("textarea", { rows: 4, "aria-label": "Cart\u00F5es em texto", style: { ...CAMPO, marginTop: 8, fontFamily: "monospace", fontSize: 12 }, value: texto, placeholder: "Frente\tVerso\tetiqueta\n<img src=\"1000148443.jpg\"> Qual o achado?\tPneumotórax hipertensivo", onChange: (e) => setTexto(e.target.value) }),
        React.createElement("label", { style: { ...rotulo, marginTop: 8 } }, "Baralho (quando a linha n\u00E3o diz)"),
        React.createElement("input", { "aria-label": "Baralho da importa\u00E7\u00E3o", style: { ...CAMPO, marginTop: 5 }, value: baralho, onChange: (e) => setBaralho(e.target.value) }),
        cartoes.length > 0 && React.createElement("div", { style: nota(8) },
            cartoes.length,
            " notas lidas",
            citadas.size ? ` · ${citadas.size} imagens citadas` : "",
            faltam.length > 0 && React.createElement("span", { style: { color: C.amber } },
                " \u00B7 faltam: ",
                faltam.slice(0, 4).join(", "),
                faltam.length > 4 ? "…" : "")),
        msg && React.createElement("div", { style: { ...nota(6), color: /Falha/.test(msg) ? C.red : C.acento } }, msg),
        React.createElement("button", { disabled: !cartoes.length, style: { ...BOTAO, marginTop: 9, width: "100%", opacity: cartoes.length ? 1 : 0.5 }, onClick: importar },
            "Importar ",
            cartoes.length || "",
            " notas")));
}
/* ---------- avaliações dos cartões (👍 bem feito / 👎 mal feito) ----------
   Opcionais, cartão a cartão, sempre à mão na revisão. Ficam na nota (sincronizam entre os aparelhos) e saem num
   relatório para colar na conversa de flashcards, que as analisa e leva em conta nos cartões novos. */
const MOTIVOS_RUIM = ["Errado ou impreciso", "Confuso ou ambíguo", "Resposta longa demais", "Pergunta vaga",
    "Muito fácil ou óbvio", "Repetido", "Fora do que cai na prova", "Imagem ruim ou faltando", "Formatação ruim"];
const textoCurto = (h, max = 300) => {
    const t = semHtml(String(h || "").replace(/<img[^>]*src=["']?([^"'>\s]+)[^>]*>/gi, " [imagem: $1] ")).replace(/\s+/g, " ").trim();
    return t.length > max ? t.slice(0, max - 1) + "…" : t;
};
function avaliacoes(todas = false) {
    return [...Cartoes.notas.values()].filter((n) => n.feedback && (todas || !n.feedback.enviadoEm) && (!n.apagada || n.feedback.nota === "ruim"))
        .sort((a, b) => (a.feedback.nota === b.feedback.nota ? a.feedback.em - b.feedback.em : a.feedback.nota === "ruim" ? -1 : 1));
}
function relatorioAvaliacoes(lista, hoje = new Date()) {
    const ruins = lista.filter((n) => n.feedback.nota === "ruim").length;
    const cab = [`AVALIAÇÕES DOS FLASHCARDS — app Planejamento de Estudos, ${hoje.toLocaleDateString("pt-BR")}`,
        "Para a conversa de flashcards: registrar em claude/avaliacoes-dos-cartoes.md e seguir o protocolo de lá",
        "(corrigir ou retirar os mal feitos e reenviar o lote; usar os bem feitos como modelo nos cartões novos).",
        `${lista.length} avaliações: ${ruins} mal feitos, ${lista.length - ruins} bem feitos.`, ""];
    const itens = lista.map((n) => {
        const f = n.feedback, lote = (n.origem || "").startsWith("lote:") ? n.origem.slice(5) : null;
        const id = lote ? `lote ${lote} · guid ${n.id.replace(/^g_/, "")}` : `cartão próprio (fora dos lotes) · nota ${n.id}`;
        const l = [`${f.nota === "ruim" ? "👎 MAL FEITO" : "👍 BEM FEITO"} · ${id}${f.nota === "ruim" ? ` · ${f.ocultar ? "oculto no app" : "continua no estudo"}` : ""}${f.corrigido ? " · já reenviado corrigido" : ""}`,
            `Baralho: ${n.baralho || "—"}`];
        if (f.motivos && f.motivos.length)
            l.push(`Motivos: ${f.motivos.join("; ")}`);
        if (f.comentario)
            l.push(`Comentário: ${f.comentario}`);
        l.push(`Frente: ${textoCurto((n.campos || [])[0])}`, `Verso: ${textoCurto((n.campos || [])[1])}`);
        return l.join("\n");
    });
    return cab.join("\n") + itens.join("\n\n") + "\n";
}
// Relatório completo das avaliações para o Claude: o app grava em avaliacoes_claude/{uid} no Firestore, cifrado com a
// chave dos lotes (o documento é de leitura pública, mas só abre com a chave). Uma automação do GitHub copia esse
// documento para o ramo "avaliacoes" do repositório do app, que a conversa de flashcards lê antes de criar ou revisar
// cartões. Basta estar logado e com a chave dos lotes: vale em qualquer aparelho, sem token.
const AVALIACOES_LIMITE = 900000; // o Firestore aceita até 1 MiB por documento
const AvaliacoesNuvem = {
    estado: { quando: Number(lsGet("estudos:avaliacoes-quando") || 0), erro: "", enviando: false }, _ouvintes: new Set(),
    on(f) { this._ouvintes.add(f); return () => this._ouvintes.delete(f); },
    _set(o) { this.estado = { ...this.estado, ...o }; this._ouvintes.forEach((f) => f(this.estado)); },
    assinatura(lista) {
        return fnv(JSON.stringify(lista.map((n) => {
            const f = n.feedback;
            return [n.id, f.nota, f.motivos || [], f.comentario || "", !!f.ocultar, !!f.corrigido, hashConteudo(n), !!n.apagada];
        }))).toString(36);
    },
    // com textos = false vai só a identificação (lote e GUID), se o relatório completo não couber no documento
    corpo(lista, textos = true) {
        return { formato: "avaliacoes-estudos", versao: 1, atualizadoEm: new Date().toISOString(), total: lista.length,
            avaliacoes: lista.map((n) => {
                const f = n.feedback, lote = (n.origem || "").startsWith("lote:") ? n.origem.slice(5) : null;
                const editado = !!(n.loteHash && hashConteudo(n) !== n.loteHash), tam = !lote || editado ? 1500 : 600;
                return { lote, guid: lote ? n.id.replace(/^g_/, "") : null, nota: n.id, baralho: n.baralho || "", avaliacao: f.nota === "ruim" ? "mal feito" : "bem feito",
                    motivos: f.motivos || [], comentario: f.comentario || "", ocultar: !!f.ocultar, corrigido: !!f.corrigido, apagada: !!n.apagada, editado,
                    em: new Date(f.em || 0).toISOString(), ...(textos ? { frente: textoCurto((n.campos || [])[0], tam), verso: textoCurto((n.campos || [])[1], tam) } : {}) };
            }) };
    },
    async enviar(chave) {
        if (!CartoesSync.pronto())
            throw new Error("entre na sua conta (Ajustes › Sincronização)");
        if (!chave)
            throw new Error("falta a chave dos lotes");
        const lista = avaliacoes(true);
        let bin = await Lotes.cifrar(this.corpo(lista), chave);
        if (bin.length > AVALIACOES_LIMITE)
            bin = await Lotes.cifrar(this.corpo(lista, false), chave);
        if (bin.length > AVALIACOES_LIMITE)
            throw new Error("relatório grande demais para a nuvem; use Copiar");
        const F = Sync._fb;
        const gravar = F.setDoc(F.doc(Sync._db, "avaliacoes_claude", Sync.user.uid), { dados: F.Bytes.fromUint8Array(bin), total: lista.length, atualizadoEm: F.serverTimestamp() });
        // sem internet a gravação fica na fila do Firestore e vai sozinha depois; aqui só não espera por ela
        let relogio;
        try {
            await Promise.race([gravar, new Promise((_, rej) => { relogio = setTimeout(() => rej(new Error("sem conexão; vai quando a internet voltar")), 20000); })]);
        }
        catch (e) {
            if (e && e.code === "permission-denied")
                throw new Error("o Firestore recusou: cole as regras novas do LEIA-ME no console do Firebase");
            throw e;
        }
        finally {
            clearTimeout(relogio);
        }
        return lista;
    },
    async sincronizar(chave) {
        if (this.estado.enviando)
            return false;
        this._set({ enviando: true, erro: "" });
        try {
            const lista = await this.enviar(chave), agora = Date.now();
            lsSet("estudos:avaliacoes-assinatura", this.assinatura(lista));
            lsSet("estudos:avaliacoes-quando", String(agora));
            const marcar = lista.filter((n) => !n.feedback.enviadoEm).map((n) => ({ ...n, feedback: { ...n.feedback, enviadoEm: agora } }));
            if (marcar.length)
                await Cartoes.salvarNotas(marcar);
            this._set({ enviando: false, quando: agora });
            return true;
        }
        catch (e) {
            this._set({ enviando: false, erro: e.message || String(e) });
            return false;
        }
    },
};
// sempre montado no app: avaliação nova ou desfeita → relatório regravado na nuvem (agrupa por 15 s)
function AvaliacoesAuto({ cfg }) {
    const v = useCartoes(), { user } = useSync(), chave = cfgCartoes(cfg).chaveLotes, [tique, setTique] = useState(0);
    // sem rede ou com erro, tenta de novo quando a conexão volta ou o app reabre
    useEffect(() => {
        const f = () => { if (document.visibilityState !== "hidden")
            setTique((x) => x + 1); };
        window.addEventListener("online", f);
        document.addEventListener("visibilitychange", f);
        return () => { window.removeEventListener("online", f); document.removeEventListener("visibilitychange", f); };
    }, []);
    const uid = user && user.uid;
    useEffect(() => {
        if (!Cartoes.pronto || !uid || !chave || !navigator.onLine)
            return;
        const lista = avaliacoes(true);
        if (AvaliacoesNuvem.assinatura(lista) === (lsGet("estudos:avaliacoes-assinatura") || AvaliacoesNuvem.assinatura([])))
            return;
        const id = setTimeout(() => AvaliacoesNuvem.sincronizar(chave), 15000);
        return () => clearTimeout(id);
    }, [v, chave, uid, tique]);
    return null;
}
// 👎: motivos (opcionais), comentário e ocultar o cartão
function AvaliacaoRuim({ nota: alvo, fechar, salvo }) {
    useVoltar(true, fechar);
    const f0 = alvo.feedback && alvo.feedback.nota === "ruim" ? alvo.feedback : null;
    const [motivos, setMotivos] = useState(f0 ? f0.motivos || [] : []), [comentario, setComentario] = useState(f0 ? f0.comentario || "" : "");
    const [ocultar, setOcultar] = useState(f0 ? !!f0.ocultar : true), [ocupado, setOcupado] = useState(false);
    const alternar = (m) => setMotivos((l) => (l.includes(m) ? l.filter((x) => x !== m) : [...l, m]));
    const salvar = async () => {
        setOcupado(true);
        await Cartoes.avaliar(alvo, { nota: "ruim", motivos, comentario: comentario.trim(), ocultar }, ocultar);
        salvo(ocultar);
    };
    return (React.createElement("div", { role: "dialog", "aria-modal": "true", "aria-label": "Cart\u00E3o mal feito", style: { position: "fixed", inset: 0, zIndex: 75, background: C.veu, display: "flex", alignItems: "flex-end" }, onClick: (e) => { if (e.target === e.currentTarget)
            fechar(); } },
        React.createElement("div", { style: { background: C.surface, width: "100%", maxHeight: "85vh", overflowY: "auto", borderRadius: "14px 14px 0 0", padding: "14px 14px 20px", borderTop: `1px solid ${C.line}` } },
            React.createElement("div", { style: { fontFamily: SERIF, fontSize: 18 } }, "O que est\u00E1 ruim neste cart\u00E3o?"),
            React.createElement("div", { style: nota(4) }, "Tudo opcional. Vai para a conversa de flashcards, que corrige o cart\u00E3o e evita o mesmo erro nos pr\u00F3ximos."),
            React.createElement("div", { style: { display: "flex", flexWrap: "wrap", gap: 6, marginTop: 10 } }, MOTIVOS_RUIM.map((m) => React.createElement("button", { key: m, "aria-pressed": motivos.includes(m), onClick: () => alternar(m), style: { ...BOTAO2, padding: "6px 10px", fontSize: 12.5, borderColor: motivos.includes(m) ? C.red : C.line, color: motivos.includes(m) ? C.red : C.ink2,
                    background: motivos.includes(m) ? "rgba(232,160,151,0.10)" : "transparent" } }, m))),
            React.createElement("textarea", { "aria-label": "Coment\u00E1rio", value: comentario, onChange: (e) => setComentario(e.target.value), rows: 3, placeholder: "Coment\u00E1rio (opcional): o que est\u00E1 errado, o que faltou, como deveria ser\u2026", style: { ...CAMPO, width: "100%", marginTop: 10, resize: "vertical", fontFamily: SANS } }),
            React.createElement("label", { style: { display: "flex", alignItems: "center", gap: 8, marginTop: 10, fontSize: 13.5 } },
                React.createElement("input", { type: "checkbox", checked: ocultar, onChange: (e) => setOcultar(e.target.checked) }),
                " N\u00E3o mostrar mais este cart\u00E3o"),
            React.createElement("div", { style: nota(2) }, "Ele volta sozinho se o Claude mandar uma vers\u00E3o corrigida. D\u00E1 para desfazer em Cart\u00F5es \u203A Avalia\u00E7\u00F5es."),
            React.createElement("div", { style: { display: "flex", gap: 8, marginTop: 14 } },
                React.createElement("button", { style: { ...BOTAO2, flex: 1 }, onClick: fechar }, "Cancelar"),
                React.createElement("button", { disabled: ocupado, style: { ...BOTAO, flex: 2 }, onClick: salvar }, "Salvar avalia\u00E7\u00E3o")))));
}
// avaliações ainda não mandadas ao Claude: copiar (para colar na conversa) ou compartilhar; lista com desfazer
function AvaliacoesClaude({ cfg }) {
    useCartoes();
    const { user } = useSync(), chave = cfgCartoes(cfg).chaveLotes;
    const [msg, setMsg] = useState(""), [ver, setVer] = useState(false), [relatorio, setRelatorio] = useState(false);
    const [auto, setAuto] = useState(AvaliacoesNuvem.estado);
    useEffect(() => AvaliacoesNuvem.on(setAuto), []);
    const ligado = !!(user && chave);
    const novas = avaliacoes(false), todas = avaliacoes(true);
    if (!todas.length)
        return null;
    const ruins = novas.filter((n) => n.feedback.nota === "ruim").length;
    const marcarEnviadas = async (lista) => {
        const agora = Date.now();
        await Cartoes.salvarNotas(lista.filter((n) => !n.feedback.enviadoEm).map((n) => ({ ...n, feedback: { ...n.feedback, enviadoEm: agora } })));
    };
    const copiar = async (lista) => {
        const t = relatorioAvaliacoes(lista);
        try {
            await navigator.clipboard.writeText(t);
        }
        catch {
            baixar("avaliacoes-flashcards.txt", t);
            setMsg("Não deu para copiar: o relatório foi baixado como arquivo. Anexe-o na conversa de flashcards.");
            await marcarEnviadas(lista);
            return;
        }
        await marcarEnviadas(lista);
        setMsg(`${lista.length} avaliações copiadas. Cole na conversa de flashcards do projeto.`);
    };
    const compartilhar = async (lista) => {
        const t = relatorioAvaliacoes(lista);
        try {
            const arq = new File([t], "avaliacoes-flashcards.txt", { type: "text/plain" });
            if (navigator.canShare && navigator.canShare({ files: [arq] }))
                await navigator.share({ files: [arq], title: "Avaliações dos flashcards" });
            else
                baixar("avaliacoes-flashcards.txt", t);
            await marcarEnviadas(lista);
            setMsg("Relatório pronto. Anexe-o na conversa de flashcards do projeto.");
        }
        catch (e) {
            if (e && e.name !== "AbortError")
                setMsg("Não foi possível compartilhar: " + (e.message || e));
        }
    };
    const desfazer = async (n) => { await Cartoes.avaliar(n, null, n.feedback.nota === "ruim" && n.feedback.ocultar ? false : undefined); };
    return (React.createElement("div", { style: { ...CARTAO, marginBottom: 10 } },
        React.createElement("div", { style: { display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 8 } },
            React.createElement("span", { style: { fontFamily: SERIF, fontSize: 16 } }, "Avalia\u00E7\u00F5es para o Claude"),
            React.createElement("button", { style: { border: "none", background: "none", color: C.acento, fontSize: 12.5, cursor: "pointer", fontFamily: SANS }, onClick: () => setVer(!ver) }, ver ? "fechar" : `ver todas (${todas.length})`)),
        ligado && React.createElement("div", { style: { ...nota(4), color: auto.erro ? C.red : C.ink2 } }, auto.erro ? React.createElement(React.Fragment, null,
            "Envio ao Claude falhou: ",
            auto.erro,
            ".",
            " ",
            React.createElement("button", { style: { border: "none", background: "none", color: C.acento, fontSize: 12.5, cursor: "pointer", padding: 0, fontFamily: SANS }, onClick: () => AvaliacoesNuvem.sincronizar(chave) }, "tentar de novo"))
            : auto.enviando ? "Enviando o relatório ao Claude…"
                : auto.quando ? `O Claude recebe sozinho · relatório atualizado em ${new Date(auto.quando).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}`
                    : "O Claude recebe sozinho · o relatório vai em alguns segundos"),
        !ligado && novas.length ? React.createElement(React.Fragment, null,
            React.createElement("div", { style: nota(4) },
                novas.length,
                " ainda n\u00E3o enviadas: ",
                ruins,
                " \uD83D\uDC4E e ",
                novas.length - ruins,
                " \uD83D\uDC4D.",
                !user ? " Entrando na sua conta, o Claude passa a receber sozinho." : " Com a chave dos lotes, o Claude passa a receber sozinho."),
            React.createElement("div", { style: { display: "flex", gap: 8, marginTop: 10 } },
                React.createElement("button", { style: { ...BOTAO, flex: 1 }, onClick: () => copiar(novas) }, "Copiar para o Claude"),
                React.createElement("button", { style: { ...BOTAO2, flex: 1 }, onClick: () => compartilhar(novas) }, "Compartilhar arquivo"))) : !ligado ? React.createElement("div", { style: nota(4) },
            "Todas as avalia\u00E7\u00F5es j\u00E1 foram enviadas.",
            " ",
            React.createElement("button", { style: { border: "none", background: "none", color: C.acento, fontSize: 12.5, cursor: "pointer", padding: 0, fontFamily: SANS }, onClick: () => copiar(todas) }, "Copiar todas de novo")) : null,
        React.createElement("div", { style: { display: "flex", gap: 14, marginTop: 8 } },
            React.createElement("button", { style: { border: "none", background: "none", color: C.acento, fontSize: 12.5, cursor: "pointer", padding: 0, fontFamily: SANS }, onClick: () => setRelatorio(!relatorio) }, relatorio ? "esconder o relatório" : "ver o relatório completo"),
            ligado && React.createElement("button", { style: { border: "none", background: "none", color: C.acento, fontSize: 12.5, cursor: "pointer", padding: 0, fontFamily: SANS }, onClick: () => copiar(todas) }, "copiar")),
        relatorio && React.createElement("pre", { "aria-label": "Relat\u00F3rio de avalia\u00E7\u00F5es", style: { whiteSpace: "pre-wrap", fontSize: 11.5, lineHeight: 1.45, color: C.ink2, background: C.noite,
                border: `1px solid ${C.line}`, borderRadius: 8, padding: 10, marginTop: 8, maxHeight: 320, overflowY: "auto", fontFamily: SANS } }, relatorioAvaliacoes(todas)),
        msg && React.createElement("div", { style: { ...nota(8), color: C.acento } }, msg),
        ver && React.createElement("div", { style: { marginTop: 10 } }, todas.map((n) => (React.createElement("div", { key: n.id, style: { display: "flex", gap: 8, alignItems: "flex-start", padding: "7px 0", borderTop: `1px solid ${C.line}` } },
            React.createElement("span", { "aria-hidden": "true" }, n.feedback.nota === "ruim" ? "👎" : "👍"),
            React.createElement("div", { style: { flex: 1, minWidth: 0, fontSize: 12.5 } },
                React.createElement("div", { style: { overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" } }, textoCurto((n.campos || [])[0], 120)),
                React.createElement("div", { style: { color: C.ink3, fontSize: 11.5 } },
                    n.baralho,
                    n.feedback.nota === "ruim" && n.feedback.ocultar && !n.feedback.corrigido ? " · oculto" : "",
                    n.feedback.corrigido ? " · voltou corrigido" : "",
                    n.feedback.enviadoEm ? " · enviada" : "")),
            React.createElement("button", { style: { border: "none", background: "none", color: C.ink2, fontSize: 12, cursor: "pointer", fontFamily: SANS }, onClick: () => desfazer(n), "aria-label": "Desfazer avalia\u00E7\u00E3o" }, "desfazer")))))));
}
// arquivo de "Exportar cartões" (restaurável em Ajustes)
const exportarCartoes = (nome = "cartoes-backup.json") => baixar(nome, JSON.stringify({ versao: 1, exportadoEm: hojeISO(),
    modelos: [...Cartoes.modelos.values()], notas: [...Cartoes.notas.values()], revisoes: Object.fromEntries(Cartoes.revisoes) }));
// baralhos dos cartões do app, para a associação aula → baralho
const baralhosDoApp = () => [...new Set([...Cartoes.notas.values()].filter((n) => !n.apagada).map((n) => n.baralho).filter(Boolean))];
// baralhos dos lotes do Claude → identificadores de baralho tirados dos GUIDs (mc-<baralho>-NNN), para o mapa de aulas
const slugsDosBaralhos = () => {
    const m = new Map();
    Cartoes.notas.forEach((n) => {
        if (n.apagada || !String(n.origem || "").startsWith("lote:"))
            return;
        const x = /^g_mc-(.+)-\d+$/.exec(n.id);
        if (x) {
            if (!m.has(n.baralho))
                m.set(n.baralho, new Set());
            m.get(n.baralho).add(x[1]);
        }
    });
    return m;
};
// cards antigos agrupados pelo baralho principal (o primeiro nível), do maior para o menor
const gruposAntigos = (lista) => {
    const g = new Map();
    lista.forEach((n) => { const k = String(n.baralho || "Sem baralho").split("::")[0] || "Sem baralho"; g.set(k, (g.get(k) || 0) + 1); });
    return [...g].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "pt-BR"));
};
// lotes do Claude pendentes (nada aparece sem a chave ou sem lote novo)
function LotesClaude({ cfg, setCfg, concluido, blocos = [] }) {
    useCartoes();
    const cc = cfgCartoes(cfg), chave = cc.chaveLotes || "";
    const [lista, setLista] = useState(null), [msg, setMsg] = useState(""), [erro, setErro] = useState(""), [ocupado, setOcupado] = useState(false);
    const [fora, setFora] = useState(() => new Set()); // grupos de cards antigos que ficam (desmarcados)
    const [verLotes, setVerLotes] = useState(false); // lista dos lotes aberta (com 2 ou mais, ela começa recolhida)
    useEffect(() => {
        if (!chave || !navigator.onLine)
            return;
        let vivo = true;
        Lotes.indice(chave).then((l) => { if (vivo) {
            setLista(l);
            setErro("");
        } }).catch((e) => { if (vivo)
            setErro(e.message || String(e)); });
        return () => { vivo = false; };
    }, [chave]);
    if (!chave)
        return null;
    const pend = lista ? Lotes.pendentes(lista, cc.lotes) : [];
    const antigos = Cartoes.pronto ? Cartoes.antigos() : [], grupos = gruposAntigos(antigos);
    const temLotes = Object.keys(cc.lotes || {}).length > 0 || pend.length > 0;
    // a pergunta sai depois de respondida (retirar ou manter); volta por Ajustes › Rever os cards antigos
    const mostrarAntigos = temLotes && antigos.length > 0 && !cc.antigosDecididos;
    if (!erro && !pend.length && !msg && !mostrarAntigos)
        return null;
    const escolhidos = antigos.filter((n) => !fora.has(String(n.baralho || "Sem baralho").split("::")[0] || "Sem baralho"));
    // depois de importar ou retirar: os flashcards do app passam a valer no plano e cada aula aponta para os baralhos que existem aqui
    const refazerAssociacao = (decidiu) => setCfg((c) => ({ ...c, cartoes: { ...cfgCartoes(c), ativo: true, ...(decidiu ? { antigosDecididos: true } : {}) },
        ankiMapa: remapearBaralhos(c.ankiMapa || {}, blocos, baralhosDoApp(), slugsDosBaralhos()) }));
    const retirar = async () => {
        // relido na hora: uma nota que a importação acabou de transformar em cartão de lote (mesmo id) não é mais antiga
        const ids = new Set(escolhidos.map((n) => n.id)), alvo = Cartoes.antigos().filter((n) => ids.has(n.id));
        if (!alvo.length)
            return "";
        exportarCartoes("cartoes-antes-de-retirar-os-antigos.json");
        const r = await Cartoes.retirarAntigos(alvo, setMsg);
        return ` ${r.n} cards antigos retirados (backup baixado; dá para desfazer em Cartões › Ajustes).`;
    };
    const importar = async (alvo, substituir = false) => {
        setOcupado(true);
        setErro("");
        let tot = { notas: 0, novas: 0, atualizadas: 0, removidas: 0, imagens: 0, imagensIguais: 0, editadas: 0, corrigidas: 0, apagadasVoce: 0 };
        try {
            for (const l of alvo) {
                const r = await Lotes.importar(l, chave, setMsg);
                Object.keys(tot).forEach((k) => { tot[k] += r[k]; });
                setCfg((c) => { const x = cfgCartoes(c); return { ...c, cartoes: { ...x, lotes: { ...(x.lotes || {}), [l.id]: l.hash } } }; });
            }
            const ret = substituir ? await retirar() : "";
            refazerAssociacao(substituir);
            const n = (x) => x.toLocaleString("pt-BR");
            setMsg(`Importado: ${n(tot.notas)} notas (${n(tot.novas)} novas, ${n(tot.atualizadas)} atualizadas${tot.removidas ? `, ${n(tot.removidas)} retiradas` : ""}), `
                + `${n(tot.imagens)} ${tot.imagens === 1 ? "imagem baixada" : "imagens baixadas"}${tot.imagensIguais ? ` (${n(tot.imagensIguais)} já estavam no aparelho)` : ""}.`
                + (tot.editadas ? ` ${tot.editadas} editados por você mantidos (a versão nova do Claude fica no editor).` : "")
                + (tot.corrigidas ? ` ${tot.corrigidas} que você marcou como mal feitos voltaram corrigidos.` : "")
                + (tot.apagadasVoce ? ` ${tot.apagadasVoce} apagados por você continuam fora.` : "") + ret);
            concluido && concluido();
        }
        catch (e) {
            setErro(e.message || String(e));
            setMsg("");
        }
        setOcupado(false);
    };
    // 2.9.3: com 2 lotes ou mais, o botão "Importar todos" vem primeiro e a lista fica recolhida
    // download estimado: em v2, o texto, mais as imagens só na primeira importação (numa correção vêm só as que mudaram)
    const tamLote = (l) => (l.tamanho || 0) + (l.pasta && !(cc.lotes || {})[l.id] ? l.tamImagens || 0 : 0);
    const varios = pend.length > 1, tamTotal = pend.reduce((s, l) => s + tamLote(l), 0), soMudou = pend.some((l) => l.pasta && (cc.lotes || {})[l.id]);
    const corrigidos = pend.filter((l) => (cc.lotes || {})[l.id]).length;
    const botaoTodos = pend.length > 0 && (varios || mostrarAntigos) && React.createElement("button", { disabled: ocupado, style: { ...BOTAO, width: "100%", marginTop: 12, minHeight: 44 }, onClick: () => importar(pend, mostrarAntigos && escolhidos.length > 0) },
        varios ? `Importar todos (${pend.length})` : "Importar",
        mostrarAntigos && escolhidos.length ? " e retirar os antigos" : "");
    return (React.createElement("div", { style: { ...CARTAO, marginBottom: 10, borderColor: C.acentoBorda } },
        React.createElement("div", { style: { fontFamily: SERIF, fontSize: 16 } }, "Lotes do Claude"),
        varios && React.createElement("div", { style: nota(4) },
            pend.length,
            " lotes para importar",
            corrigidos ? ` (${corrigidos === pend.length ? "todos" : corrigidos} com versão corrigida)` : "",
            " \u00B7",
            " ",
            pend.reduce((s, l) => s + (l.cartoes || 0), 0).toLocaleString("pt-BR"),
            " cart\u00F5es",
            tamTotal ? ` · ${soMudou ? "cerca de " : ""}${fmtTam(tamTotal)} para baixar` : "",
            soMudou ? " (das imagens, só as que mudaram)" : ""),
        !mostrarAntigos && botaoTodos,
        varios && React.createElement("button", { onClick: () => setVerLotes((v) => !v), style: { border: "none", background: "none", color: C.acento, fontSize: 12.5,
                cursor: "pointer", fontFamily: SANS, padding: "12px 0", minHeight: 44, display: "block" } }, verLotes ? "Esconder a lista" : `Ver os ${pend.length} lotes`),
        (!varios || verLotes) && pend.map((l) => (React.createElement("div", { key: l.id, style: { display: "flex", alignItems: "center", gap: 10, marginTop: 8 } },
            React.createElement("div", { style: { flex: 1, fontSize: 13 } },
                l.titulo || l.id,
                React.createElement("div", { style: { fontSize: 11.5, color: C.ink2 } },
                    l.cartoes || 0,
                    " cart\u00F5es",
                    l.imagens ? ` · ${l.imagens} imagens` : "",
                    tamLote(l) ? ` · ${fmtTam(tamLote(l))}` : "",
                    (cc.lotes || {})[l.id] ? " · versão corrigida" : "")),
            React.createElement("button", { disabled: ocupado, style: { ...BOTAO2, padding: "0 14px", minHeight: 44, fontSize: 12.5 }, onClick: () => importar([l]) }, "Importar")))),
        mostrarAntigos && React.createElement("div", { style: { marginTop: pend.length ? 14 : 8, paddingTop: pend.length ? 12 : 0, borderTop: pend.length ? `1px solid ${C.line}` : "none" } },
            React.createElement("div", { style: { fontSize: 13.5, fontWeight: 600 } }, "Cards antigos"),
            React.createElement("div", { style: nota(3) },
                antigos.length,
                " cards vieram do Anki ou de texto importado, de antes dos lotes. Os marcados saem do estudo",
                pend.length ? " ao importar" : "",
                "; os criados por voc\u00EA no app ficam."),
            grupos.map(([g, n]) => (React.createElement("label", { key: g, style: { display: "flex", alignItems: "center", gap: 9, fontSize: 13, marginTop: 7, cursor: "pointer" } },
                React.createElement("input", { type: "checkbox", checked: !fora.has(g), "aria-label": `Retirar ${g}`, onChange: () => setFora((f) => { const x = new Set(f); if (x.has(g))
                        x.delete(g);
                    else
                        x.add(g); return x; }) }),
                React.createElement("span", { style: { flex: 1 } }, g),
                React.createElement("span", { style: { color: C.ink2, fontSize: 12 } }, n)))),
            React.createElement("div", { style: nota(6) }, "Antes de retirar, o app baixa um backup dos cart\u00F5es. As respostas ficam guardadas e d\u00E1 para desfazer em Ajustes."),
            !pend.length && React.createElement("button", { disabled: ocupado || !escolhidos.length, style: { ...BOTAO2, width: "100%", marginTop: 10 }, onClick: async () => {
                    setOcupado(true);
                    setErro("");
                    try {
                        const ret = await retirar();
                        refazerAssociacao(true);
                        setMsg(ret.trim());
                    }
                    catch (e) {
                        setErro(e.message || String(e));
                        setMsg("");
                    }
                    setOcupado(false);
                } },
                "Retirar ",
                escolhidos.length,
                " cards antigos"),
            React.createElement("button", { disabled: ocupado, style: { border: "none", background: "none", color: C.ink2, fontSize: 12.5, cursor: "pointer", padding: "10px 0 0", fontFamily: SANS }, onClick: () => setCfg((c) => ({ ...c, cartoes: { ...cfgCartoes(c), antigosDecididos: true } })) }, "Manter todos e n\u00E3o perguntar de novo")),
        mostrarAntigos && botaoTodos,
        msg && React.createElement("div", { style: { ...nota(8), color: C.acento } }, msg),
        erro && React.createElement("div", { style: { ...nota(8), color: C.red } }, erro)));
}
function AjustesCartoes({ cfg, setCfg }) {
    const cc = cfgCartoes(cfg);
    const mudar = (o) => setCfg((c) => ({ ...c, cartoes: { ...cfgCartoes(c), ...o } }));
    return (React.createElement("div", null,
        React.createElement("label", { style: { display: "flex", gap: 9, alignItems: "flex-start", fontSize: 13.5, cursor: "pointer" } },
            React.createElement("input", { type: "checkbox", checked: cc.ativo, onChange: (e) => mudar({ ativo: e.target.checked }), style: { marginTop: 3 } }),
            React.createElement("span", null,
                "Usar os flashcards do app nas revis\u00F5es do plano",
                React.createElement("div", { style: nota(3) }, "Ligado: as revis\u00F5es do plano s\u00E3o conferidas pelos cart\u00F5es daqui (mesma associa\u00E7\u00E3o aula \u2192 baralho da aba Dados) e a leitura do Anki fica desligada."))),
        React.createElement("label", { style: { ...rotulo, marginTop: 12 } },
            "Cart\u00F5es novos por dia: ",
            cc.novosPorDia),
        React.createElement("input", { "aria-label": "Cart\u00F5es novos por dia", type: "range", min: 0, max: 100, step: 5, value: cc.novosPorDia, style: { width: "100%" }, onChange: (e) => mudar({ novosPorDia: Number(e.target.value) }) }),
        React.createElement("label", { style: { ...rotulo, marginTop: 10 } },
            "Reten\u00E7\u00E3o desejada: ",
            Math.round(cc.retencao * 100),
            "%"),
        React.createElement("input", { "aria-label": "Reten\u00E7\u00E3o desejada", type: "range", min: 0.8, max: 0.97, step: 0.01, value: cc.retencao, style: { width: "100%" }, onChange: (e) => mudar({ retencao: Number(e.target.value) }) }),
        React.createElement("div", { style: nota(4) },
            "Probabilidade de lembrar no dia da revis\u00E3o. Mais alta: mais revis\u00F5es por dia. 90% \u00E9 o padr\u00E3o do FSRS; acima de 95% a carga cresce depressa. Os intervalos n\u00E3o passam da data da prova (",
            cfg.dataProva ? fmt(cfg.dataProva) : "não definida",
            "). Como no Anki, a data de cada revis\u00E3o varia alguns dias (at\u00E9 \u00B115%); aqui a varia\u00E7\u00E3o favorece os dias com mais tempo de estudo pela escala, e dias \u201Csem estudo\u201D n\u00E3o recebem revis\u00F5es."),
        React.createElement("label", { style: { ...rotulo, marginTop: 12 } }, "Chave dos lotes do Claude"),
        React.createElement("input", { "aria-label": "Chave dos lotes do Claude", style: { ...CAMPO, marginTop: 5, fontFamily: "monospace" }, value: cc.chaveLotes || "", placeholder: "cole a chave (ou abra o link que o Claude mandou)", autoComplete: "off", spellCheck: false, onChange: (e) => mudar({ chaveLotes: e.target.value.trim() }) }),
        React.createElement("div", { style: nota(4) }, "Com a chave, os lotes de cart\u00F5es aprovados na conversa de flashcards aparecem no alto desta aba para importar. Vale para todos os aparelhos da conta."),
        React.createElement(Retirados, { cfg: cfg, setCfg: setCfg })));
}
// cards antigos retirados ao importar os lotes: dá para trazer de volta (as respostas continuam guardadas)
function Retirados({ cfg, setCfg }) {
    useCartoes();
    const [msg, setMsg] = useState("");
    const grupos = Cartoes.retiradas(), decididos = cfgCartoes(cfg).antigosDecididos, antigos = decididos && Cartoes.pronto ? Cartoes.antigos().length : 0;
    if (!grupos.length && !msg && !antigos)
        return null;
    return (React.createElement(React.Fragment, null,
        React.createElement("label", { style: { ...rotulo, marginTop: 14 } }, "Cards antigos"),
        antigos > 0 && React.createElement("div", { style: { display: "flex", alignItems: "center", gap: 10, marginTop: 6, fontSize: 13 } },
            React.createElement("span", { style: { flex: 1 } },
                antigos,
                " ainda no estudo"),
            React.createElement("button", { style: { ...BOTAO2, padding: "6px 11px", fontSize: 12.5 }, onClick: () => setCfg((c) => ({ ...c, cartoes: { ...cfgCartoes(c), antigosDecididos: false } })) }, "Rever")),
        grupos.map(([em, n]) => (React.createElement("div", { key: em, style: { display: "flex", alignItems: "center", gap: 10, marginTop: 6, fontSize: 13 } },
            React.createElement("span", { style: { flex: 1 } },
                n,
                " cards retirados \u00B7 ",
                new Date(em).toLocaleDateString("pt-BR")),
            React.createElement("button", { style: { ...BOTAO2, padding: "6px 11px", fontSize: 12.5 }, onClick: async () => { const k = await Cartoes.restaurarRetirados(em); setMsg(`${k} cards antigos voltaram ao estudo.`); } }, "Restaurar")))),
        msg && React.createElement("div", { style: { ...nota(6), color: C.acento } }, msg)));
}
function PainelCartoes({ cfg, setCfg, estudar, editar, blocos }) {
    const v = useCartoes();
    const [secao, setSecao] = useState(""), [abertos, setAbertos] = useState(() => new Set()), [st, setSt] = useState(CartoesSync.status);
    const [msgBackup, setMsgBackup] = useState(""), arqBackup = useRef(null);
    useEffect(() => CartoesSync.on(setSt), []);
    const r = useMemo(() => (Cartoes.pronto ? Cartoes.resumo() : null), [v]);
    const prev = useMemo(() => (Cartoes.pronto ? Cartoes.previsaoMinutos(diaDeEstudo(Date.now()), 7) : {}), [v]);
    const arvore = useMemo(() => (r ? arvoreBaralhos(r.porBaralho) : null), [r]);
    if (!Cartoes.pronto)
        return React.createElement("div", { style: nota(14) }, Cartoes.erro || "Abrindo os cartões…");
    const total = r.vencidos + r.novosHoje, seg = Cartoes.segundosPorCartao();
    const alternar = (n) => setAbertos((a) => { const s = new Set(a); if (s.has(n))
        s.delete(n);
    else
        s.add(n); return s; });
    const ativar = () => { if (!cfgCartoes(cfg).ativo)
        setCfg((c) => ({ ...c, cartoes: { ...cfgCartoes(c), ativo: true } })); };
    const exportar = () => exportarCartoes();
    const botaoSecao = (k, l, extra = {}) => React.createElement("button", { key: k, onClick: () => setSecao(secao === k ? "" : k), "aria-expanded": secao === k, style: { ...BOTAO2, padding: "7px 11px", fontSize: 12.5, ...extra, ...(secao === k ? { background: C.acento, color: C.noite } : {}) } }, l);
    // ações menos frequentes: links com área de toque generosa
    const linkSecao = (k, l) => React.createElement("button", { key: k, onClick: () => setSecao(secao === k ? "" : k), "aria-expanded": secao === k, style: { border: "none", background: "none", padding: "10px 6px", cursor: "pointer", fontFamily: SANS, fontSize: 12.5,
            color: secao === k ? C.ink : C.acento, fontWeight: secao === k ? 650 : 450, textDecoration: secao === k ? "underline" : "none" } }, l);
    return (React.createElement("div", { style: { paddingTop: 14 } },
        React.createElement("div", { style: { ...CARTAO, marginBottom: 10 } },
            React.createElement("div", { style: { display: "flex", justifyContent: "space-between", alignItems: "baseline" } },
                React.createElement("span", { style: { fontFamily: SERIF, fontSize: 18 } }, "Flashcards de hoje"),
                React.createElement("span", { style: { fontSize: 11.5, color: C.ink2 } }, r.feitosHoje ? `${r.feitosHoje} ${r.feitosHoje === 1 ? "resposta" : "respostas"} hoje` : "")),
            r.total === 0 ? React.createElement("div", { style: nota(6) }, "Nenhum cart\u00E3o ainda. Importe a cole\u00E7\u00E3o do Anki ou crie o primeiro cart\u00E3o.") : React.createElement(React.Fragment, null,
                React.createElement("div", { style: { display: "flex", gap: 16, marginTop: 8, fontSize: 13 } },
                    React.createElement("span", null,
                        React.createElement("b", { style: { color: C.ok, fontSize: 18 } }, r.vencidos),
                        " revis\u00F5es"),
                    React.createElement("span", null,
                        React.createElement("b", { style: { color: C.card, fontSize: 18 } }, r.novosHoje),
                        " novos"),
                    React.createElement("span", { style: { color: C.ink2 } },
                        "~",
                        fmtMin(Math.round((r.vencidos + r.novosHoje * 3) * seg / 60)))),
                React.createElement("button", { disabled: !total, style: { ...BOTAO, width: "100%", marginTop: 10, padding: 12, opacity: total ? 1 : 0.5 }, onClick: () => estudar(null, "Todos os baralhos") }, total ? "Estudar" : "Nada para hoje")),
            React.createElement("div", { style: { display: "flex", gap: 8, marginTop: 10 } },
                React.createElement("button", { style: { ...BOTAO2, flex: 1, padding: "10px 8px", fontSize: 13 }, onClick: () => editar(null) }, "Novo cart\u00E3o"),
                botaoSecao("buscar", "Buscar e editar", { flex: 1, padding: "10px 8px", fontSize: 13 })),
            React.createElement("div", { style: { display: "flex", justifyContent: "space-between", marginTop: 6 } },
                linkSecao("anki", "Importar do Anki"),
                linkSecao("texto", "Importar texto"),
                linkSecao("ajustes", "Ajustes")),
            !cfgCartoes(cfg).ativo && r.total > 0 && React.createElement("div", { style: { ...nota(10), color: C.amber } }, "As revis\u00F5es do plano ainda s\u00E3o conferidas pelo Anki. Para usar os cart\u00F5es daqui: Ajustes \u203A \u201CUsar os flashcards do app\u201D.")),
        secao && React.createElement("div", { style: { ...CARTAO, marginTop: 10 } },
            secao === "buscar" && React.createElement(Navegador, { editar: editar }),
            secao === "anki" && React.createElement(ImportarAnki, { concluido: ativar }),
            secao === "texto" && React.createElement(ImportarTexto, { concluido: ativar }),
            secao === "ajustes" && React.createElement(React.Fragment, null,
                React.createElement(AjustesCartoes, { cfg: cfg, setCfg: setCfg }),
                React.createElement("div", { style: { display: "flex", gap: 7, marginTop: 14, flexWrap: "wrap" } },
                    React.createElement("button", { style: BOTAO2, onClick: exportar }, "Exportar cart\u00F5es (JSON, sem imagens)"),
                    React.createElement("button", { style: BOTAO2, onClick: () => arqBackup.current.click() }, "Restaurar cart\u00F5es"),
                    React.createElement("input", { ref: arqBackup, type: "file", accept: ".json,application/json", style: { display: "none" }, onChange: async (e) => {
                            const f = e.target.files[0];
                            e.target.value = "";
                            if (!f)
                                return;
                            try {
                                const r = await Cartoes.restaurar(JSON.parse(await f.text()));
                                setMsgBackup(`Restaurado: ${r.notas} notas novas ou mais recentes, ${r.revisoes} respostas acrescentadas.`);
                            }
                            catch (er) {
                                setMsgBackup("Não foi possível restaurar: " + (er.message || er));
                            }
                        } })),
                msgBackup && React.createElement("div", { style: { ...nota(8), color: /Não foi/.test(msgBackup) ? C.red : C.acento } }, msgBackup),
                React.createElement("div", { style: nota(6) }, "Restaurar soma ao que j\u00E1 existe: nenhuma nota mais recente nem resposta \u00E9 apagada. As imagens n\u00E3o v\u00E3o no arquivo; v\u00EAm da nuvem."))),
        React.createElement("div", { style: { marginTop: 10 } },
            React.createElement(LotesClaude, { cfg: cfg, setCfg: setCfg, concluido: ativar, blocos: blocos }),
            React.createElement(AvaliacoesClaude, { cfg: cfg })),
        r.total > 0 && React.createElement("div", { style: { ...CARTAO, marginTop: 10 } },
            React.createElement("div", { style: { display: "flex", fontSize: 11.5, color: C.ink2, paddingBottom: 4 } },
                React.createElement("span", { style: { flex: 1 } }, "Baralhos"),
                React.createElement("span", { style: { minWidth: 34, textAlign: "right" } }, "rev."),
                React.createElement("span", { style: { minWidth: 34, textAlign: "right" } }, "novos")),
            [...arvore.filhos.values()].sort((a, b) => a.rotulo.localeCompare(b.rotulo, "pt-BR", { numeric: true })).map((no) => React.createElement(NoBaralho, { key: no.nome, no: no, nivel: 0, estudar: (n) => estudar(doBaralho(n), n), abertos: abertos, alternar: alternar }))),
        r.total > 0 && React.createElement("div", { style: { ...CARTAO, marginTop: 10 } },
            React.createElement("div", { style: { fontSize: 13 } }, "Pr\u00F3ximos 7 dias"),
            React.createElement("div", { style: { display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gap: 4, marginTop: 8 } }, Array.from({ length: 7 }, (_, i) => {
                const d = addDays(diaDeEstudo(Date.now()), i);
                return React.createElement("div", { key: d, style: { textAlign: "center", fontSize: 11.5, color: C.ink2 } },
                    nomeDia(d).slice(0, 3),
                    React.createElement("div", { style: { color: C.ink, fontSize: 13, marginTop: 2 } }, prev[d] ? fmtMin(prev[d]) : "–"));
            })),
            React.createElement("div", { style: nota(6) },
                "Tempo previsto (revis\u00F5es que vencem + novos do dia), com ",
                seg,
                " s por cart\u00E3o ",
                Cartoes.revisoes.size ? "pela sua média" : "(estimativa inicial)",
                ".")),
        React.createElement(GraficoCartoes, null),
        React.createElement("div", { style: { ...nota(10), textAlign: "center" } },
            r.total,
            " cart\u00F5es \u00B7 ",
            Sync.user ? (st === "ligado" ? "sincronizando com a sua conta" : st || "aguardando a conexão") : "só neste aparelho (entre na conta em Dados para sincronizar)")));
}
// Cartões por dia, como o gráfico de revisões do Anki: barras empilhadas (novos, reforços do dia, revisões), período
// de 1 mês, 3 meses ou 1 ano (este por semana), em quantidade ou tempo; toque numa barra para ver o dia.
// Cores validadas para daltonismo sobre a superfície do cartão (azul, laranja, verde-água).
const SERIES_CARTOES = [["novo", "Novos", "#338ced", "novo"], ["reforco", "Reforços", "#e76624", "reforço"], ["revisao", "Revisões", "#00a888", "revisão"]];
const PERIODOS_CARTOES = [[30, "1 mês"], [91, "3 meses"], [365, "1 ano"]];
function GraficoCartoes() {
    const v = useCartoes();
    const [periodo, setPeriodo] = useState(30), [tempo, setTempo] = useState(false), [sel, setSel] = useState(null), [tabela, setTabela] = useState(false);
    const dados = useMemo(() => {
        const hist = Cartoes.historicoDiario(), hoje = diaDeEstudo(Date.now()), porSemana = periodo > 120;
        const passo = porSemana ? 7 : 1, n = Math.ceil(periodo / passo), barras = [];
        for (let i = n - 1; i >= 0; i--) {
            const fim = addDays(hoje, -i * passo), ini = addDays(fim, -(passo - 1));
            const b = { ini, fim, novo: 0, reforco: 0, revisao: 0, msNovo: 0, msReforco: 0, msRevisao: 0, erros: 0, dias: 0 };
            for (let k = 0; k < passo; k++) {
                const d = hist.get(addDays(ini, k));
                if (!d)
                    continue;
                b.dias++;
                Object.keys(d).forEach((x) => { b[x] += d[x]; });
            }
            barras.push(b);
        }
        const valor = (b, k) => (tempo ? b["ms" + k[0].toUpperCase() + k.slice(1)] / 60e3 : b[k]);
        const total = (b) => SERIES_CARTOES.reduce((a, [k]) => a + valor(b, k), 0);
        let diasEstudados = 0, cartoes = 0, ms = 0;
        for (let k = 0; k < periodo; k++) {
            const d = hist.get(addDays(hoje, -k));
            if (d) {
                diasEstudados++;
                cartoes += d.novo + d.reforco + d.revisao;
                ms += d.msNovo + d.msReforco + d.msRevisao;
            }
        }
        return { barras, valor, total, porSemana, diasEstudados, cartoes, ms, max: Math.max(1, ...barras.map(total)) };
    }, [v, periodo, tempo]);
    useEffect(() => setSel(null), [periodo, tempo]);
    if (!Cartoes.historicoDiario().size)
        return null;
    const W = 340, H = 150, esq = 30, base = H - 18, n = dados.barras.length, larg = (W - esq) / n, gap = n > 60 ? 1 : 2;
    // escala "redonda" para as linhas de grade
    const passoY = (() => { const bruto = dados.max / 3, p = 10 ** Math.floor(Math.log10(bruto)); return [1, 2, 5, 10].map((m) => m * p).find((x) => x >= bruto) || p; })();
    const topo = Math.ceil(dados.max / passoY) * passoY, y = (x) => base - (x / topo) * (base - 8);
    const fmtV = (x) => { const r = Math.round(x); return tempo ? (r >= 60 ? `${Math.floor(r / 60)}h${String(r % 60).padStart(2, "0")}` : `${r} min`) : String(r); };
    const rot = (b) => (dados.porSemana ? `semana de ${fmtCurto(b.ini)}` : fmtCurto(b.fim));
    const b = sel !== null ? dados.barras[sel] : null;
    const seg = (o, rotulo, at, set) => (React.createElement("div", { role: "group", "aria-label": rotulo, style: { display: "flex", border: `1px solid ${C.line}`, borderRadius: 8, overflow: "hidden" } }, o.map(([k, t]) => React.createElement("button", { key: t, "aria-pressed": at === k, onClick: () => set(k), style: { border: "none", padding: "6px 10px", minHeight: 40, fontSize: 12.5, cursor: "pointer",
            fontFamily: SANS, background: at === k ? C.acentoSuave : "transparent", color: at === k ? C.acento : C.ink2, fontWeight: at === k ? 650 : 450 } }, t))));
    const ticks = [0, Math.floor((n - 1) / 2), n - 1];
    return (React.createElement("div", { style: { ...CARTAO, marginTop: 10 } },
        React.createElement("div", { style: { fontFamily: SERIF, fontSize: 16 } }, "Cart\u00F5es por dia"),
        React.createElement("div", { style: { display: "flex", justifyContent: "space-between", gap: 8, marginTop: 8, flexWrap: "wrap" } },
            seg(PERIODOS_CARTOES, "Período", periodo, setPeriodo),
            seg([[false, "Cartões"], [true, "Tempo"]], "Medida", tempo, setTempo)),
        React.createElement("div", { style: { display: "flex", gap: 12, marginTop: 10, fontSize: 12, color: C.ink2, flexWrap: "wrap" } }, SERIES_CARTOES.map(([k, t, cor]) => React.createElement("span", { key: k, style: { display: "inline-flex", alignItems: "center", gap: 5 } },
            React.createElement("span", { "aria-hidden": "true", style: { width: 9, height: 9, borderRadius: 2, background: cor } }),
            t))),
        React.createElement("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": `Cartões por dia: ${dados.cartoes} respostas em ${dados.diasEstudados} dias estudados`, style: { width: "100%", height: "auto", marginTop: 6, display: "block", touchAction: "manipulation" } },
            [1, 2, 3].map((k) => k * passoY <= topo && React.createElement("g", { key: k },
                React.createElement("line", { x1: esq, x2: W, y1: y(k * passoY), y2: y(k * passoY), stroke: C.line, strokeWidth: "1" }),
                React.createElement("text", { x: esq - 4, y: y(k * passoY) + 3.5, textAnchor: "end", fontSize: "9.5", fill: C.ink2, fontFamily: SANS }, fmtV(k * passoY)))),
            dados.barras.map((bb, i) => {
                let topoAcum = base;
                const x = esq + i * larg + gap / 2, w = Math.max(1, larg - gap);
                const partes = SERIES_CARTOES.map(([k, , cor]) => {
                    const val = dados.valor(bb, k);
                    if (!val)
                        return null;
                    const h = Math.max(1, base - y(val)), yy = topoAcum - h;
                    topoAcum = yy - (w > 3 ? 1 : 0);
                    return React.createElement("rect", { key: k, x: x, y: yy, width: w, height: h, fill: cor, rx: w > 5 ? 1.5 : 0 });
                });
                return React.createElement("g", { key: i, opacity: sel === null || sel === i ? 1 : 0.45 },
                    partes,
                    React.createElement("rect", { x: esq + i * larg, y: 0, width: larg, height: base, fill: "transparent", style: { cursor: "pointer" }, onClick: () => setSel(sel === i ? null : i), onMouseEnter: () => setSel(i) },
                        React.createElement("title", null, `${rot(bb)}: ${fmtV(dados.total(bb))}`)));
            }),
            React.createElement("line", { x1: esq, x2: W, y1: base, y2: base, stroke: C.contorno, strokeWidth: "1" }),
            ticks.map((i) => React.createElement("text", { key: i, x: esq + i * larg + larg / 2, y: H - 4, fontSize: "9.5", fill: C.ink2, fontFamily: SANS, textAnchor: i === 0 ? "start" : i === n - 1 ? "end" : "middle" }, fmtCurto(dados.barras[i].fim)))),
        React.createElement("div", { "aria-live": "polite", style: { minHeight: 34, fontSize: 12.5, marginTop: 4 } }, b ? React.createElement(React.Fragment, null,
            React.createElement("b", null, rot(b)),
            dados.total(b) ? React.createElement(React.Fragment, null,
                ": ",
                SERIES_CARTOES.map(([k, t, , um]) => `${fmtV(dados.valor(b, k))} ${tempo ? "de " + t.toLowerCase() : dados.valor(b, k) === 1 ? um : t.toLowerCase()}`).join(" · "),
                !tempo && b.erros ? ` · ${b.erros} “errei”` : "") : ": sem estudo")
            : React.createElement("span", { style: { color: C.ink2 } },
                "Toque numa barra para ver o ",
                dados.porSemana ? "período" : "dia",
                ".")),
        React.createElement("div", { style: { display: "grid", gridTemplateColumns: "1fr 1fr", gap: "6px 12px", fontSize: 12.5, marginTop: 6 } },
            React.createElement("span", { style: { color: C.ink2 } }, "Dias estudados"),
            React.createElement("span", null,
                dados.diasEstudados,
                " de ",
                periodo,
                " (",
                Math.round((100 * dados.diasEstudados) / periodo),
                "%)"),
            React.createElement("span", { style: { color: C.ink2 } }, "Total"),
            React.createElement("span", null,
                dados.cartoes,
                " cart\u00F5es \u00B7 ",
                fmtMinCurto(dados.ms / 60e3)),
            React.createElement("span", { style: { color: C.ink2 } }, "M\u00E9dia por dia estudado"),
            React.createElement("span", null, dados.diasEstudados ? `${Math.round(dados.cartoes / dados.diasEstudados)} cartões · ${fmtMinCurto(dados.ms / 60e3 / dados.diasEstudados)}` : "–"),
            React.createElement("span", { style: { color: C.ink2 } }, "M\u00E9dia no per\u00EDodo"),
            React.createElement("span", null,
                Math.round(dados.cartoes / periodo),
                " cart\u00F5es por dia")),
        React.createElement("button", { onClick: () => setTabela(!tabela), "aria-expanded": tabela, style: { border: "none", background: "none", color: C.acento, fontSize: 12.5,
                cursor: "pointer", padding: "10px 0 0", minHeight: 44, fontFamily: SANS } }, tabela ? "esconder a tabela" : "ver em tabela"),
        tabela && React.createElement("table", { style: { width: "100%", fontSize: 12, marginTop: 6, borderCollapse: "collapse" } },
            React.createElement("thead", null,
                React.createElement("tr", { style: { color: C.ink2, textAlign: "right" } },
                    React.createElement("th", { style: { textAlign: "left", fontWeight: 450 } }, dados.porSemana ? "Semana" : "Dia"),
                    SERIES_CARTOES.map(([k, t]) => React.createElement("th", { key: k, style: { fontWeight: 450 } }, t)),
                    React.createElement("th", { style: { fontWeight: 450 } }, "Tempo"))),
            React.createElement("tbody", null, [...dados.barras].reverse().filter((x) => x.novo + x.reforco + x.revisao).map((x) => (React.createElement("tr", { key: x.ini, style: { textAlign: "right", borderTop: `1px solid ${C.line}` } },
                React.createElement("td", { style: { textAlign: "left", padding: "4px 0" } }, rot(x)),
                React.createElement("td", null, x.novo),
                React.createElement("td", null, x.reforco),
                React.createElement("td", null, x.revisao),
                React.createElement("td", null, fmtMinCurto((x.msNovo + x.msReforco + x.msRevisao) / 60e3)))))))));
}
// (arredonda antes de separar horas e minutos: 119,6 min = 2 h 00, não 1 h 60)
const fmtMinCurto = (m) => { const r = Math.round(m); return r >= 60 ? `${Math.floor(r / 60)} h ${String(r % 60).padStart(2, "0")}` : `${Math.max(m > 0 ? 1 : 0, r)} min`; };
// linha do cartão "Hoje" (aba Semana)
function LinhaFlashHoje({ dia, estudar }) {
    const v = useCartoes();
    const r = useMemo(() => (Cartoes.pronto ? Cartoes.resumo() : null), [v]);
    if (!r || !r.total)
        return null;
    const n = r.vencidos + r.novosHoje, min = Math.round(((r.vencidos + r.novosHoje * 3) * Cartoes.segundosPorCartao()) / 60);
    return (React.createElement("div", { style: { display: "flex", alignItems: "center", gap: 10, marginTop: 9, padding: "8px 10px", background: C.noite, borderRadius: 9 } },
        React.createElement("div", { style: { flex: 1, fontSize: 12.5, lineHeight: 1.4 } },
            React.createElement("span", { style: { color: C.rev, fontWeight: 600 } }, "Flashcards"),
            " ",
            n ? React.createElement(React.Fragment, null,
                n,
                " para hoje \u00B7 ~",
                fmtMin(Math.max(1, min))) : React.createElement("span", { style: { color: C.ok } }, "em dia"),
            dia.flash > 0 && React.createElement("div", { style: { fontSize: 11.5, color: C.ink2 } },
                fmtMin(dia.flash),
                " reservados no dia para os cart\u00F5es fora das revis\u00F5es do plano")),
        n > 0 && React.createElement("button", { style: { ...BOTAO, padding: "0 16px", minHeight: 44, fontSize: 13 }, onClick: estudar }, "Estudar")));
}
ReactDOM.createRoot(document.getElementById("raiz")).render(React.createElement(Protecao, null,
    React.createElement(App, null)));
