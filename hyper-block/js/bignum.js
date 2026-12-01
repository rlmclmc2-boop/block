(function (global) {
  'use strict';
  const HB = (global.HB = global.HB || {});
  const { BigInt, Map, Math, Number, String } = global;

  const SUFFIXES = [
    '', 'K', 'M', 'B', 'T',
    'Qa', 'Qi', 'Sx', 'Sp', 'Oc', 'No', 'Dc',
    'UDc', 'DDc', 'TDc', 'QaDc', 'QiDc', 'SxDc', 'SpDc', 'OcDc', 'NoDc', 'Vg'
  ];

  const MAX_EXP = 1e9;
  const MAX_EXACT_INTEGER = 999999999999999999n;
  const MAX_SAFE_INTEGER = BigInt(Number.MAX_SAFE_INTEGER);
  const MAX_DECIMAL_DIGITS = 80;
  const MAX_DECIMAL_UNITS = 10n ** BigInt(MAX_DECIMAL_DIGITS);
  const DECIMAL_SCALES = [1n];
  const POWERS_OF_TEN = Array.from({ length: 41 }, (_, i) => Math.pow(10, i - 20));
  const MANTISSA_EXPONENTS = Array.from({ length: MAX_DECIMAL_DIGITS }, (_, i) => 'e-' + i);
  const nativeDecimalParts = new Map();
  const smallIntegerParts = [];
  const extendedIntegerPartsByDigits = new Map();
  const DECIMAL_UNITS = Symbol('decimal units');
  const NATIVE_VALUE = Symbol('native input');
  const ZERO = Object.freeze({ m: 0, e: 0 });
  const ONE = Object.freeze({ m: 1, e: 0, i: 1 });

  function mantissaLog(m) {
    return m >= 1 && m < 10 ? 0 : m >= 10 && m < 99 ? 1 : Math.floor(Math.log10(m));
  }

  function normalize(m, e) {
    if (!Number.isFinite(m) || !Number.isFinite(e) || m <= 0) {
      return ZERO;
    }
    const integer = e === 0 && Number.isSafeInteger(m) ? m : null;
    const log = mantissaLog(m);
    if (log !== 0) {
      m = m / (POWERS_OF_TEN[log + 20] ?? Math.pow(10, log));
      e += log;
    }
    if (m >= 10) {
      m /= 10;
      e += 1;
    } else if (m < 1 && m > 0) {
      m *= 10;
      e -= 1;
    }
    if (e > MAX_EXP) {
      return { m: 9.999999, e: MAX_EXP };
    }
    if (e < -300) {
      return ZERO;
    }
    return integer === null ? { m, e } : { m, e, i: integer };
  }

  function from(val) {
    if (val == null) return ZERO;
    if (typeof val === 'object' && 'm' in val && 'e' in val) {
      const amount = normalize(Number(val.m), Number(val.e));
      if (Number.isSafeInteger(val.i) && val.i >= 0) {
        const exact = normalize(val.i, 0);
        if (exact.m === amount.m && exact.e === amount.e) return exact;
      }
      if (typeof val.x === 'string' && /^\d{16,18}$/.test(val.x)) {
        const exact = fromInteger(BigInt(val.x));
        if (exact.x && exact.m === amount.m && exact.e === amount.e) return exact;
      }
      if (typeof val.n === 'number' && Number.isFinite(val.n) && val.n > 0 && !Number.isInteger(val.n)) {
        const exact = from(val.n);
        if (exact.n !== undefined && exact.m === amount.m && exact.e === amount.e) return exact;
      }
      if (typeof val.d === 'string' && val.d.length <= MAX_DECIMAL_DIGITS && /^[1-9]\d*$/.test(val.d) &&
          Number.isInteger(val.s) && val.s > 0 && val.s <= MAX_DECIMAL_DIGITS) {
        const exact = fromDecimal(BigInt(val.d), val.s);
        if (exact.d === val.d && exact.s === val.s && exact.m === amount.m && exact.e === amount.e) return exact;
      }
      // Version 1 saves without an exact field still use their stored decimal mantissa.
      if (amount.e >= 0 && amount.e <= 15) {
        const legacy = Number(`${amount.m}e${amount.e}`);
        if (Number.isSafeInteger(legacy) && legacy / Math.pow(10, amount.e) === amount.m) {
          return normalize(legacy, 0);
        }
      }
      return amount;
    }
    if (typeof val === 'bigint') return val > 0n ? fromInteger(val) : ZERO;
    if (typeof val === 'number') {
      if (!Number.isFinite(val) || val <= 0) return ZERO;
      if (Number.isInteger(val) && !Number.isSafeInteger(val) && val < 1e18) return fromInteger(BigInt(val));
      const amount = normalize(val, 0);
      if (!Number.isInteger(val)) {
        if (amount.e >= 12 && amount.e <= 15) amount.n = val;
        else if (amount.m && amount.m * Math.pow(10, amount.e) !== val) amount[NATIVE_VALUE] = val;
      }
      return amount;
    }
    if (typeof val === 'string') {
      const s = val.trim();
      if (!s) return ZERO;
      const decimal = /^([+-]?)(\d*)(?:\.(\d*))?(?:e([+-]?\d+))?$/i.exec(s);
      if (decimal && (decimal[2] || decimal[3])) {
        if (decimal[1] === '-') return ZERO;
        const fraction = decimal[3] ?? '';
        let digits = (decimal[2] + fraction).replace(/^0+/, '');
        if (!digits) return ZERO;
        let places = fraction.length - Number(decimal[4] ?? 0);
        // Strip trailing zeros before checking the limits of the exact representation.
        let end = digits.length;
        while (digits[end - 1] === '0') end--;
        places -= digits.length - end;
        digits = digits.slice(0, end);
        const fixed = decimal[4] === undefined && fraction && s.length <= MAX_DECIMAL_DIGITS + 2;
        if (places > 0 && (fixed || (places <= MAX_DECIMAL_DIGITS && digits.length <= MAX_DECIMAL_DIGITS))) {
          return fromDecimal(BigInt(digits), places);
        }
        if (places <= 0 && digits.length - places <= 18) {
          return fromInteger(scaleDecimal(BigInt(digits), -places));
        }
        const exponent = digits.length - 1 - places;
        if (exponent < 16) {
          const native = Number(s);
          if (native < 1e16) return from(native);
        }
        const mantissa = Number(digits[0] + '.' + digits.slice(1));
        return normalize(mantissa, exponent);
      }
      const idx = s.toLowerCase().indexOf('e');
      if (idx !== -1) {
        const m = parseFloat(s.slice(0, idx));
        const e = parseFloat(s.slice(idx + 1));
        if (!Number.isFinite(m) || !Number.isFinite(e) || m <= 0) return ZERO;
        const intE = Math.floor(e);
        const fracE = e - intE;
        return normalize(m * Math.pow(10, fracE), intE);
      }
      const n = parseFloat(s);
      return normalize(n, 0);
    }
    return ZERO;
  }

  function asBN(val) {
    if (val !== null && typeof val === 'object' && typeof val.m === 'number' && typeof val.e === 'number') {
      return val;
    }
    return from(val);
  }

  function clone(a) {
    return { ...from(a) };
  }

  function isZero(a) {
    return !a || a.m <= 0;
  }

  function cmp(a, b) {
    a = asBN(a);
    b = asBN(b);
    if (a === b) return 0;
    if (a.m === 0 && b.m === 0) return 0;
    if (a.m === 0) return -1;
    if (b.m === 0) return 1;
    if (a.i !== undefined && b.i !== undefined) return Math.sign(a.i - b.i);
    if (a.x !== undefined || b.x !== undefined) {
      const ax = asExactInteger(a), bx = asExactInteger(b);
      if (ax !== null && bx !== null) return ax === bx ? 0 : ax > bx ? 1 : -1;
    }
    // The mantissa is a rounded projection. Well-separated values need no exact expansion.
    if (Math.abs(a.e - b.e) > 1) return a.e > b.e ? 1 : -1;
    if (a.e === b.e && Math.abs(a.m - b.m) > 1e-12) return a.m > b.m ? 1 : -1;
    const exact = decimalOperands(a, b, true);
    if (exact) {
      const [left, right, scaleA, scaleB] = exact;
      const diff = scaleDecimal(left, scaleB - scaleA) - scaleDecimal(right, scaleA - scaleB);
      return diff === 0n ? 0 : diff > 0n ? 1 : -1;
    }
    if (a.e !== b.e) return a.e > b.e ? 1 : -1;
    if (a.m === b.m) return 0;
    return a.m > b.m ? 1 : -1;
  }

  function gte(a, b) { return cmp(a, b) >= 0; }
  function gt(a, b) { return cmp(a, b) > 0; }
  function lte(a, b) { return cmp(a, b) <= 0; }
  function lt(a, b) { return cmp(a, b) < 0; }

  function asSafeInteger(a) {
    return a.i ?? (a.e === 0 && a.d === undefined && a[NATIVE_VALUE] === undefined && Number.isInteger(a.m) ? a.m : NaN);
  }

  function asExactInteger(a) {
    if (a.x !== undefined) return extendedIntegerParts(a)[0];
    const n = asSafeInteger(a);
    return Number.isSafeInteger(n) ? BigInt(n) : null;
  }

  function fromInteger(n) {
    const amount = normalize(Number(n), 0);
    if (n > MAX_SAFE_INTEGER && n <= MAX_EXACT_INTEGER) amount.x = n.toString();
    return amount;
  }

  function extendedIntegerParts(a) {
    const digits = a.x;
    let parts = extendedIntegerPartsByDigits.get(digits);
    if (!parts) {
      parts = [BigInt(digits), 0];
      if (extendedIntegerPartsByDigits.size >= 512) extendedIntegerPartsByDigits.clear();
      extendedIntegerPartsByDigits.set(digits, parts);
    }
    return parts;
  }

  function exactDecimal(a) {
    if (a.d !== undefined) {
      const cached = a[DECIMAL_UNITS];
      if (cached?.[2] === a.d && cached[1] === a.s) return cached;
      return [BigInt(a.d), a.s];
    }
    const integer = a.i;
    if (integer !== undefined) {
      if (integer >= 0 && integer < 256) return smallIntegerParts[integer] ??= [BigInt(integer), 0];
      return [BigInt(integer), 0];
    }
    if (a.x !== undefined) return extendedIntegerParts(a);
    if (a.n !== undefined) {
      // Legacy native fractions are at least 1e12, so they have at most 13 binary fraction bits.
      return [BigInt(a.n * 2 ** 13) * 5n ** 13n, 13];
    }
    if (a.e < -MAX_DECIMAL_DIGITS || a.e >= 16) return null;
    const value = a[NATIVE_VALUE] ?? a.m * (POWERS_OF_TEN[a.e + 20] ?? Math.pow(10, a.e));
    const cached = nativeDecimalParts.get(value);
    if (cached) return cached;
    const text = String(value);
    const marker = text.indexOf('e');
    const digits = marker < 0 ? text : text.slice(0, marker);
    const exponent = marker < 0 ? 0 : Number(text.slice(marker + 1));
    const point = digits.indexOf('.');
    const units = BigInt(point < 0 ? digits : digits.slice(0, point) + digits.slice(point + 1));
    const places = (point < 0 ? 0 : digits.length - point - 1) - exponent;
    const parts = places > 0 ? [units, places] : [scaleDecimal(units, -places), 0];
    if (nativeDecimalParts.size >= 1024) nativeDecimalParts.clear();
    nativeDecimalParts.set(value, parts);
    return parts;
  }

  function decimalScale(places) {
    while (DECIMAL_SCALES.length <= places) DECIMAL_SCALES.push(DECIMAL_SCALES.at(-1) * 10n);
    return DECIMAL_SCALES[places];
  }

  function scaleDecimal(units, places) {
    return places > 0 ? units * (DECIMAL_SCALES[places] ?? decimalScale(places)) : units;
  }

  function decimalOperands(a, b, includeMixedIntegers = false) {
    if (a.d === undefined && b.d === undefined && a.n === undefined && b.n === undefined) {
      const aIsInteger = a.i !== undefined || a.x !== undefined;
      const bIsInteger = b.i !== undefined || b.x !== undefined;
      if (!includeMixedIntegers || aIsInteger === bIsInteger) return null;
    }
    if ((a.e >= 16 && a.d === undefined && a.x === undefined) ||
        (b.e >= 16 && b.d === undefined && b.x === undefined)) return null;
    const left = exactDecimal(a), right = exactDecimal(b);
    return left && right ? [left[0], right[0], left[1], right[1]] : null;
  }

  function fromDecimal(units, places) {
    if (!places || units === 0n) return fromInteger(units);
    if (places <= MAX_DECIMAL_DIGITS && Number.isInteger(places) && places > 0) {
      const scale = DECIMAL_SCALES[places] ?? decimalScale(places);
      if (units % scale === 0n) return fromInteger(units / scale);
    }
    let digits = units.toString();
    let end = digits.length;
    while (places && digits[end - 1] === '0') { end--; places--; }
    if (end !== digits.length) {
      digits = digits.slice(0, end);
      units = BigInt(digits);
    }
    if (!places) return fromInteger(units);
    const exponent = digits.length - 1;
    let m = Number(digits + (MANTISSA_EXPONENTS[exponent] ?? ('e-' + exponent)));
    let e = exponent - places;
    if (m === 10) { m = 1; e++; }
    if (e < -300) return ZERO;
    if (digits.length > MAX_DECIMAL_DIGITS || places > MAX_DECIMAL_DIGITS) return { m, e };
    return { m, e, d: digits, s: places, [DECIMAL_UNITS]: [units, places, digits] };
  }

  function divideDecimal(numerator, divisor) {
    if (numerator % divisor === 0n) return fromInteger(numerator / divisor);
    let a = numerator, b = divisor;
    while (b) [a, b] = [b, a % b];
    let reduced = divisor / a;
    let twos = 0, fives = 0;
    while (reduced % 2n === 0n) { reduced /= 2n; twos++; }
    while (reduced % 5n === 0n) { reduced /= 5n; fives++; }
    const places = Math.max(twos, fives);
    if (reduced !== 1n || places > MAX_DECIMAL_DIGITS) return null;
    return fromDecimal(scaleDecimal(numerator, places) / divisor, places);
  }

  function add(a, b) {
    a = asBN(a);
    b = asBN(b);
    if (a.m === 0) return b;
    if (b.m === 0) return a;
    const sum = a.i + b.i;
    if (Number.isSafeInteger(sum)) return normalize(sum, 0);
    const exact = decimalOperands(a, b, true);
    if (exact) {
      const [left, right, scaleA, scaleB] = exact;
      return fromDecimal(scaleDecimal(left, scaleB - scaleA) + scaleDecimal(right, scaleA - scaleB), Math.max(scaleA, scaleB));
    }
    if (Number.isFinite(sum) || a.x !== undefined || b.x !== undefined) {
      const ai = asExactInteger(a), bi = asExactInteger(b);
      if (ai !== null && bi !== null) return fromInteger(ai + bi);
    }
    return addMantissas(a, b);
  }

  function addMantissas(a, b) {
    if (a.e < b.e) {
      const t = a; a = b; b = t;
    }
    const diff = a.e - b.e;
    if (diff > 17) return a;
    return normalize(a.m + b.m * (POWERS_OF_TEN[20 - diff] ?? Math.pow(10, -diff)), a.e);
  }

  function isApproximate(amount) {
    return amount.e >= 16 && amount.m !== 0 && amount.d === undefined &&
      amount.x === undefined && amount.n === undefined && amount.i === undefined;
  }

  function isLargeMantissa(amount) {
    return isApproximate(amount) && amount.e < MAX_EXP - 32 && amount.m >= 1 && amount.m < 10;
  }

  function canDeferDecimal(units, places) {
    // Extra trailing zeros are harmless while the result still represents a
    // fractional decimal. An exact integer can take a different path in add().
    return places > 0 && places <= MAX_DECIMAL_DIGITS &&
      units > 0n && units < MAX_DECIMAL_UNITS &&
      (units % 10n !== 0n || units % (DECIMAL_SCALES[places] ?? decimalScale(places)) !== 0n);
  }

  function sumProducts(initial, terms) {
    let total = initial;
    let units = 0n, places = 0;
    for (let i = 0; i < terms.length; i += 2) {
      if (!places && (total.m === 0 || isLargeMantissa(total))) {
        // Round in the same order as mul() and add(), keeping the intermediate
        // mantissas and exponents in locals while neither operation needs exact fields.
        let { m, e } = total;
        for (; i < terms.length; i += 2) {
          const amount = terms[i];
          if (amount.m === 0) continue;
          const factor = terms[i + 1];
          let termM = amount.m;
          let termE = amount.e;
          if (factor === 1) {
            if ((!m || termE - e > 17) && !isLargeMantissa(amount)) break;
          } else {
            if (typeof factor !== 'number' || !(factor >= 1e-20 && factor <= Number.MAX_SAFE_INTEGER)) break;
            if (m !== 0 && Number.isSafeInteger(amount.i) && Number.isSafeInteger(factor)) {
              termM = amount.i * factor;
              if (!Number.isSafeInteger(termM)) break;
              termE = 0;
            } else {
              // This exponent headroom keeps numeric factor products below MAX_EXP.
              if (!isLargeMantissa(amount)) break;
              let exponent = mantissaLog(factor);
              let mantissa = exponent === 0 ? factor : factor / POWERS_OF_TEN[20 + exponent];
              if (mantissa >= 10) { mantissa /= 10; exponent++; }
              else if (mantissa < 1) { mantissa *= 10; exponent--; }
              termM *= mantissa;
              termE += exponent;
            }
            if (termM >= 10) {
              const log = mantissaLog(termM);
              termM /= POWERS_OF_TEN[20 + log];
              termE += log;
              if (termM < 1) { termM *= 10; termE--; }
              else if (termM >= 10) { termM /= 10; termE++; }
            }
            if (termE < 16 && m === 0) break;
          }

          if (m === 0) { m = termM; e = termE; continue; }
          if (e < termE) {
            const smallerM = m, smallerE = e;
            m = termM; e = termE;
            termM = smallerM; termE = smallerE;
          }
          const diff = e - termE;
          if (diff > 17) continue;
          m += termM * (POWERS_OF_TEN[20 - diff] ?? Math.pow(10, -diff));
          if (m >= 10) {
            m /= 10;
            e++;
            if (e > MAX_EXP) ({ m, e } = normalize(m, e));
          }
        }
        if (m !== total.m || e !== total.e) total = { m, e };
        if (i === terms.length) break;
      }

      let amount = terms[i];
      if (amount.m === 0) continue;
      let productUnits, productPlaces;
      const multiplier = terms[i + 1];
      if (!places && isApproximate(total)) {
        // If even the upper decade of the exact product is outside add()'s
        // mantissa window, its decimal units and rounded projection are immaterial.
        if (amount.d !== undefined && amount.i === undefined &&
            Number.isSafeInteger(multiplier) && multiplier > 1 &&
            amount.d.length - amount.s + mantissaLog(multiplier) + 2 < total.e - 17) continue;
        const gained = multiplier === 1 ? amount : mul(amount, multiplier);
        if (gained.m !== 0) total = addMantissas(total, gained);
        continue;
      }
      const integerFactor = Number.isSafeInteger(multiplier) && multiplier > 1;
      if (multiplier !== 1) {
        if (integerFactor && amount.d !== undefined && amount.i === undefined) {
          const decimal = exactDecimal(amount);
          productUnits = decimal[0] * BigInt(multiplier);
          productPlaces = decimal[1];
        } else {
          const factor = asBN(multiplier);
          const operands = factor.m && factor.i !== 1 && amount.i !== 1 && decimalOperands(amount, factor, true);
          if (operands) {
            const [left, right, scaleA, scaleB] = operands;
            productUnits = left * right;
            productPlaces = scaleA + scaleB;
          } else {
            amount = mul(amount, factor);
          }
        }
        if (productPlaces !== undefined && !canDeferDecimal(productUnits, productPlaces)) {
          amount = fromDecimal(productUnits, productPlaces);
          productPlaces = undefined;
        }
      }
      if (productPlaces === undefined && amount.m === 0) continue;
      if (productPlaces !== undefined && !places && total.m === 0) {
        units = productUnits;
        places = productPlaces;
        continue;
      }
      const left = !places && productPlaces !== undefined ? exactDecimal(total) : null;
      if (places || left) {
        const right = productPlaces === undefined ? exactDecimal(amount) : null;
        if (productPlaces !== undefined || right) {
          const leftUnits = left ? left[0] : units;
          const leftPlaces = left ? left[1] : places;
          const rightUnits = right ? right[0] : productUnits;
          const rightPlaces = right ? right[1] : productPlaces;
          const next = scaleDecimal(leftUnits, rightPlaces - leftPlaces) + scaleDecimal(rightUnits, leftPlaces - rightPlaces);
          const nextPlaces = Math.max(leftPlaces, rightPlaces);
          if (canDeferDecimal(next, nextPlaces)) {
            units = next;
            places = nextPlaces;
          } else {
            total = fromDecimal(next, nextPlaces);
            places = 0;
          }
          continue;
        }
        total = fromDecimal(units, places);
        places = 0;
      }
      if (productPlaces !== undefined) {
        total = add(total, fromDecimal(productUnits, productPlaces));
        continue;
      }
      const exact = total.m && decimalOperands(total, amount, true);
      if (exact) {
        const [left, right, scaleA, scaleB] = exact;
        const next = scaleDecimal(left, scaleB - scaleA) + scaleDecimal(right, scaleA - scaleB);
        const nextPlaces = Math.max(scaleA, scaleB);
        if (canDeferDecimal(next, nextPlaces)) {
          units = next;
          places = nextPlaces;
        } else {
          total = fromDecimal(next, nextPlaces);
        }
      } else {
        total = add(total, amount);
      }
    }
    return places ? fromDecimal(units, places) : total;
  }

  function sub(a, b) {
    a = asBN(a);
    b = asBN(b);
    if (b.m === 0) return a;
    const difference = a.i - b.i;
    if (Number.isSafeInteger(difference)) return from(difference);
    const exact = decimalOperands(a, b, true);
    if (exact) {
      const [left, right, scaleA, scaleB] = exact;
      const units = scaleDecimal(left, scaleB - scaleA) - scaleDecimal(right, scaleA - scaleB);
      return units > 0n ? fromDecimal(units, Math.max(scaleA, scaleB)) : ZERO;
    }
    if (cmp(a, b) <= 0) return ZERO;
    if (a.x !== undefined || b.x !== undefined) {
      const ai = asExactInteger(a), bi = asExactInteger(b);
      if (ai !== null && bi !== null) return fromInteger(ai - bi);
    }
    const diff = a.e - b.e;
    if (diff === 1) return normalize(a.m * 10 - b.m, b.e);
    if (diff > 17) return a;
    return normalize(a.m - b.m * Math.pow(10, -diff), a.e);
  }

  function mul(a, b) {
    a = asBN(a);
    if (a.e >= 16 && typeof b === 'number' && b >= 1e-20 && b <= Number.MAX_SAFE_INTEGER && isApproximate(a)) {
      if (b === 1) return a;
      let e = mantissaLog(b);
      let m = e === 0 ? b : b / POWERS_OF_TEN[20 + e];
      if (m >= 10) { m /= 10; e++; }
      else if (m < 1) { m *= 10; e--; }
      return normalize(a.m * m, a.e + e);
    }
    b = asBN(b);
    if (a.m === 0 || b.m === 0) return ZERO;
    if (a.i === 1) return b;
    if (b.i === 1) return a;
    if (isApproximate(a) || isApproximate(b)) return normalize(a.m * b.m, a.e + b.e);
    const product = a.i * b.i;
    if (Number.isSafeInteger(product)) return normalize(product, 0);
    const exact = decimalOperands(a, b, true);
    if (exact) {
      const [left, right, scaleA, scaleB] = exact;
      return fromDecimal(left * right, scaleA + scaleB);
    }
    if (Number.isFinite(product) || a.x !== undefined || b.x !== undefined) {
      const ai = asExactInteger(a), bi = asExactInteger(b);
      if (ai !== null && bi !== null) return fromInteger(ai * bi);
    }
    return normalize(a.m * b.m, a.e + b.e);
  }

  function div(a, b) {
    a = asBN(a);
    b = asBN(b);
    if (a.m === 0) return ZERO;
    if (b.m === 0) return { m: 9.999999, e: MAX_EXP };
    const denominator = asSafeInteger(b);
    if (denominator === 1) return a;
    const exact = decimalOperands(a, b);
    if (exact) {
      const [left, right, scaleA, scaleB] = exact;
      const numerator = scaleDecimal(left, scaleB - scaleA);
      const divisor = scaleDecimal(right, scaleA - scaleB);
      return divideDecimal(numerator, divisor) ?? normalize(a.m / b.m, a.e - b.e);
    }
    const numerator = asSafeInteger(a);
    if (Number.isSafeInteger(numerator) && Number.isSafeInteger(denominator)) {
      const quotient = numerator / denominator;
      if (quotient >= 1e12 && numerator % denominator !== 0) {
        return divideDecimal(BigInt(numerator), BigInt(denominator)) ?? from(quotient);
      }
      return from(quotient);
    } else if (a.x !== undefined || b.x !== undefined) {
      const ai = asExactInteger(a), bi = asExactInteger(b);
      if (ai !== null && bi !== null) return divideDecimal(ai, bi) ?? normalize(a.m / b.m, a.e - b.e);
    }
    return normalize(a.m / b.m, a.e - b.e);
  }

  function pow(base, exp) {
    const b = asBN(base);
    if (exp === 0) return ONE;
    if (b.m === 0) return ZERO;
    if (typeof exp === 'number') {
      if (Number.isInteger(exp) && exp > 0) {
        if (exp === 1) return b;
        const integer = asExactInteger(b);
        if (integer === 1n) return ONE;
        if (integer !== null && exp <= 59) {
          const exact = integer ** BigInt(exp);
          if (exact <= MAX_EXACT_INTEGER) return fromInteger(exact);
        }
      }
      const totalLog10 = (Math.log10(b.m) + b.e) * exp;
      if (!Number.isFinite(totalLog10)) return { m: 9.999999, e: MAX_EXP };
      if (totalLog10 < -300) return ZERO;
      const e = Math.floor(totalLog10);
      const frac = totalLog10 - e;
      return normalize(Math.pow(10, frac), e);
    }
    return ONE;
  }

  function pow10(exp) {
    if (!Number.isFinite(exp)) return { m: 9.999999, e: MAX_EXP };
    const e = Math.floor(exp);
    const frac = exp - e;
    return normalize(Math.pow(10, frac), e);
  }

  function log10(a) {
    a = asBN(a);
    if (a.m <= 0) return -Infinity;
    return Math.log10(a.m) + a.e;
  }

  function ceil(a) {
    a = asBN(a);
    if (a.m === 0) return a;
    if (a.e < 0) return ONE;
    if (a.d !== undefined) return fromInteger(BigInt(a.d) / 10n ** BigInt(a.s) + 1n);
    if (a.i !== undefined || a.x !== undefined || a.e >= 16) return a;
    return from(Math.ceil(toNumber(a)));
  }

  function floor(a) {
    a = asBN(a);
    if (a.m === 0 || a.e < 0) return ZERO;
    if (a.d !== undefined) return fromInteger(BigInt(a.d) / 10n ** BigInt(a.s));
    if (a.i !== undefined || a.x !== undefined || a.e >= 16) return a;
    return from(Math.floor(toNumber(a)));
  }

  function max(a, b) {
    return cmp(a, b) >= 0 ? asBN(a) : asBN(b);
  }

  function min(a, b) {
    return cmp(a, b) <= 0 ? asBN(a) : asBN(b);
  }

  function toNumber(a) {
    a = asBN(a);
    if (a.i !== undefined) return a.i;
    if (a.x !== undefined) return Number(a.x);
    if (a.n !== undefined) return a.n;
    if (a.d !== undefined) return Number(a.d + 'e-' + a.s);
    if (a.m === 0) return 0;
    if (a.e > 308) return Infinity;
    return a.m * Math.pow(10, a.e);
  }

  function format(a, decimals) {
    a = asBN(a);
    if (a.m === 0) return '0';
    const dec = decimals == null ? 2 : decimals;
    if (a.e < 3 && a.e >= 0) {
      const val = a.m * Math.pow(10, a.e);
      if (Math.abs(val - Math.round(val)) < 1e-6) {
        const rounded = Math.round(val);
        if (rounded < 1000) return rounded.toString();
      } else if (val < 999.5) {
        return val.toFixed(val < 10 ? 1 : 0);
      }
      // Carry over to 1.00K when rounding hits 1000
      return (val / 1000).toFixed(dec) + SUFFIXES[1];
    }
    if (a.e < 0) {
      return toNumber(a).toFixed(2);
    }
    let tier = Math.floor(a.e / 3);
    if (tier < SUFFIXES.length) {
      let scaled = a.m * Math.pow(10, a.e - tier * 3);
      if (Number(scaled.toFixed(dec)) >= 1000) {
        tier += 1;
        scaled /= 1000;
      }
      if (tier < SUFFIXES.length) {
        return scaled.toFixed(dec) + SUFFIXES[tier];
      }
    }
    if (a.e >= 100000) {
      return a.m.toFixed(1) + 'e' + format(from(a.e), 0);
    }
    const sciDec = (decimals == null && a.e >= 1000) ? 1 : dec;
    return a.m.toFixed(sciDec) + 'e' + a.e;
  }

  HB.BN = {
    from, clone, isZero, cmp, gte, gt, lte, lt,
    add, sumProducts, sub, mul, div, pow, pow10, log10, ceil, floor, max, min,
    toNumber, format
  };
})(typeof window !== 'undefined' ? window : globalThis);
