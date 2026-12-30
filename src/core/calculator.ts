/**
 * Pure calculator engine supporting arithmetic, percentages, unit/currency conversions,
 * number base conversions, and simple date math (inspired by Tinycast's CalculatorEngine).
 */

export interface CalcEvaluation {
  kind: 'arithmetic' | 'unit' | 'currency' | 'date' | 'base';
  expression: string;
  result: string;
  rawValue: number | string;
  note: string;
}

const LENGTH_TO_M: Record<string, { factor: number; label: string }> = {
  mm: { factor: 0.001, label: 'mm' },
  cm: { factor: 0.01, label: 'cm' },
  m: { factor: 1, label: 'm' },
  km: { factor: 1000, label: 'km' },
  in: { factor: 0.0254, label: 'in' },
  inch: { factor: 0.0254, label: 'in' },
  ft: { factor: 0.3048, label: 'ft' },
  yd: { factor: 0.9144, label: 'yd' },
  mi: { factor: 1609.344, label: 'mi' },
};

const MASS_TO_G: Record<string, { factor: number; label: string }> = {
  mg: { factor: 0.001, label: 'mg' },
  g: { factor: 1, label: 'g' },
  kg: { factor: 1000, label: 'kg' },
  oz: { factor: 28.349523125, label: 'oz' },
  lb: { factor: 453.59237, label: 'lb' },
  lbs: { factor: 453.59237, label: 'lb' },
};

const DATA_TO_BYTES: Record<string, { factor: number; label: string }> = {
  b: { factor: 1, label: 'B' },
  kb: { factor: 1024, label: 'KB' },
  mb: { factor: 1024 ** 2, label: 'MB' },
  gb: { factor: 1024 ** 3, label: 'GB' },
  tb: { factor: 1024 ** 4, label: 'TB' },
};

// Fixed reference rates for offline deterministic preview calculations
const USD_RATES: Record<string, { perUsd: number; label: string }> = {
  usd: { perUsd: 1, label: 'USD' },
  cny: { perUsd: 7.24, label: 'CNY' },
  rmb: { perUsd: 7.24, label: 'CNY' },
  eur: { perUsd: 0.92, label: 'EUR' },
  jpy: { perUsd: 154.5, label: 'JPY' },
  gbp: { perUsd: 0.79, label: 'GBP' },
  hkd: { perUsd: 7.78, label: 'HKD' },
};

function formatNumber(n: number): string {
  if (!Number.isFinite(n)) return 'NaN';
  if (Math.abs(n) >= 1e12 || (Math.abs(n) > 0 && Math.abs(n) < 1e-6)) {
    return n.toExponential(4);
  }
  const rounded = Math.round(n * 1e6) / 1e6;
  return rounded.toLocaleString('en-US', {
    maximumFractionDigits: Math.abs(rounded) >= 100 ? 2 : 4,
  });
}

function tryConvertTemperature(value: number, from: string, to: string): number | null {
  const f = from.toLowerCase();
  const t = to.toLowerCase();
  const isTemp = (u: string) => u === 'c' || u === 'f' || u === 'k';
  if (!isTemp(f) || !isTemp(t)) return null;
  let celsius = value;
  if (f === 'f') celsius = (value - 32) * (5 / 9);
  if (f === 'k') celsius = value - 273.15;
  if (t === 'c') return celsius;
  if (t === 'f') return celsius * (9 / 5) + 32;
  return celsius + 273.15;
}

function tryConvertUnits(input: string): CalcEvaluation | null {
  const m = input.match(/^(-?\d+(?:\.\d+)?)\s*([a-zA-Z]+)\s+(?:to|in|->)\s+([a-zA-Z]+)$/i);
  if (!m) return null;
  const value = Number(m[1]);
  const from = m[2].toLowerCase();
  const to = m[3].toLowerCase();
  if (!Number.isFinite(value)) return null;

  const temp = tryConvertTemperature(value, from, to);
  if (temp !== null) {
    const label = to.toUpperCase();
    return {
      kind: 'unit',
      expression: input,
      result: `${formatNumber(temp)} °${label}`,
      rawValue: Math.round(temp * 100) / 100,
      note: '温度换算',
    };
  }

  for (const [table, note] of [
    [LENGTH_TO_M, '长度换算'],
    [MASS_TO_G, '重量换算'],
    [DATA_TO_BYTES, '存储单位换算'],
  ] as const) {
    if (from in table && to in table) {
      const converted = (value * table[from].factor) / table[to].factor;
      return {
        kind: 'unit',
        expression: input,
        result: `${formatNumber(converted)} ${table[to].label}`,
        rawValue: converted,
        note,
      };
    }
  }

  if (from in USD_RATES && to in USD_RATES) {
    const inUsd = value / USD_RATES[from].perUsd;
    const converted = inUsd * USD_RATES[to].perUsd;
    return {
      kind: 'currency',
      expression: input,
      result: `${formatNumber(converted)} ${USD_RATES[to].label}`,
      rawValue: Math.round(converted * 100) / 100,
      note: '汇率估算（本地参考汇率）',
    };
  }

  return null;
}

function tryConvertBase(input: string): CalcEvaluation | null {
  const m = input.match(/^(0x[0-9a-f]+|0b[01]+|\d+)\s+(?:to|in)\s+(hex|bin|dec)$/i);
  if (!m) return null;
  const raw = m[1].toLowerCase();
  const target = m[2].toLowerCase();
  let num: number;
  if (raw.startsWith('0x')) num = parseInt(raw.slice(2), 16);
  else if (raw.startsWith('0b')) num = parseInt(raw.slice(2), 2);
  else num = parseInt(raw, 10);
  if (!Number.isSafeInteger(num)) return null;

  let formatted = '';
  if (target === 'hex') formatted = `0x${num.toString(16).toUpperCase()}`;
  else if (target === 'bin') formatted = `0b${num.toString(2)}`;
  else formatted = num.toString(10);

  return {
    kind: 'base',
    expression: input,
    result: formatted,
    rawValue: formatted,
    note: '进制转换',
  };
}

function tryDateMath(input: string, now: Date): CalcEvaluation | null {
  const m = input.match(/^today\s*([+-])\s*(\d+)\s*(day|days|week|weeks)$/i);
  if (!m) return null;
  const sign = m[1] === '-' ? -1 : 1;
  const count = parseInt(m[2], 10);
  const unit = m[3].toLowerCase().startsWith('week') ? 7 : 1;
  const target = new Date(now.getFullYear(), now.getMonth(), now.getDate() + sign * count * unit);
  const yyyy = target.getFullYear();
  const mm = String(target.getMonth() + 1).padStart(2, '0');
  const dd = String(target.getDate()).padStart(2, '0');
  const weekday = target.toLocaleDateString('zh-CN', { weekday: 'short' });
  return {
    kind: 'date',
    expression: input,
    result: `${yyyy}-${mm}-${dd} (${weekday})`,
    rawValue: `${yyyy}-${mm}-${dd}`,
    note: '日期计算',
  };
}

// Recursive descent parser (safe, no eval / new Function)
class ArithmeticParser {
  private pos = 0;
  private src: string;

  constructor(src: string) {
    this.src = src.replace(/\s+/g, '');
  }

  parse(): number {
    if (!this.src) throw new Error('empty');
    const val = this.parseExpression();
    if (this.pos !== this.src.length) throw new Error('unexpected token');
    return val;
  }

  private peek(): string {
    return this.src[this.pos] ?? '';
  }

  private parseExpression(): number {
    let left = this.parseTerm();
    while (this.peek() === '+' || this.peek() === '-') {
      const op = this.src[this.pos++];
      const right = this.parseTerm();
      left = op === '+' ? left + right : left - right;
    }
    return left;
  }

  private parseTerm(): number {
    let left = this.parsePower();
    while (this.peek() === '*' || this.peek() === '/') {
      const op = this.src[this.pos++];
      const right = this.parsePower();
      if (op === '/') {
        if (right === 0) throw new Error('div zero');
        left /= right;
      } else {
        left *= right;
      }
    }
    return left;
  }

  private parsePower(): number {
    const base = this.parseUnary();
    if (this.peek() === '^') {
      this.pos++;
      return Math.pow(base, this.parsePower());
    }
    return base;
  }

  private parseUnary(): number {
    if (this.peek() === '+') {
      this.pos++;
      return this.parseUnary();
    }
    if (this.peek() === '-') {
      this.pos++;
      return -this.parseUnary();
    }
    return this.parsePostfix();
  }

  private parsePostfix(): number {
    let val = this.parsePrimary();
    while (this.peek() === '%') {
      this.pos++;
      val /= 100;
    }
    return val;
  }

  private parsePrimary(): number {
    if (this.peek() === '(') {
      this.pos++;
      const val = this.parseExpression();
      if (this.peek() !== ')') throw new Error('missing )');
      this.pos++;
      return val;
    }

    const numMatch = this.src.slice(this.pos).match(/^\d+(?:\.\d+)?/);
    if (numMatch) {
      this.pos += numMatch[0].length;
      return Number(numMatch[0]);
    }

    const idMatch = this.src.slice(this.pos).match(/^(sqrt|abs|round|floor|ceil|pi)/i);
    if (idMatch) {
      const name = idMatch[1].toLowerCase();
      this.pos += name.length;
      if (name === 'pi') return Math.PI;
      if (this.peek() !== '(') throw new Error('expected (');
      this.pos++;
      const arg = this.parseExpression();
      if (this.peek() !== ')') throw new Error('missing )');
      this.pos++;
      if (name === 'sqrt') return Math.sqrt(arg);
      if (name === 'abs') return Math.abs(arg);
      if (name === 'round') return Math.round(arg);
      if (name === 'floor') return Math.floor(arg);
      if (name === 'ceil') return Math.ceil(arg);
    }

    throw new Error('invalid token');
  }
}

export function evaluateQuery(query: string, now: Date = new Date()): CalcEvaluation | null {
  const trimmed = query.trim();
  if (!trimmed) return null;

  const base = tryConvertBase(trimmed);
  if (base) return base;

  const unit = tryConvertUnits(trimmed);
  if (unit) return unit;

  const date = tryDateMath(trimmed, now);
  if (date) return date;

  // Percentage phrase: "15% of 240"
  const pct = trimmed.match(/^(-?\d+(?:\.\d+)?)\s*%\s+of\s+(-?\d+(?:\.\d+)?)$/i);
  if (pct) {
    const val = (Number(pct[1]) / 100) * Number(pct[2]);
    return {
      kind: 'arithmetic',
      expression: trimmed,
      result: formatNumber(val),
      rawValue: val,
      note: '百分比计算',
    };
  }

  // Only treat as arithmetic if it contains an operator, parens, %, or known function
  if (!/[+\-*/^%()]|\b(sqrt|abs|round|floor|ceil|pi)\b/i.test(trimmed)) {
    return null;
  }

  try {
    const normalized = trimmed.replace(/×/g, '*').replace(/÷/g, '/');
    const result = new ArithmeticParser(normalized).parse();
    if (!Number.isFinite(result)) return null;
    return {
      kind: 'arithmetic',
      expression: trimmed,
      result: formatNumber(result),
      rawValue: result,
      note: '即时计算（回车复制）',
    };
  } catch {
    return null;
  }
}
