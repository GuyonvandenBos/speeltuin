# Trading Floor

Five paper-trading desks and six agents on real crypto prices, day and night. Pretend money only: there is no wallet, no key and no way to place a real order.

Open: https://guyonvandenbos.github.io/speeltuin/tradingfloor/

## What it does

Every hour, 15 coins go past **Scanner → Guard → Sizer → Executor → Logger → Auditor**. Each desk has $10,000 and its own idea:

| Desk | Idea |
| --- | --- |
| Trend | Buys new 30-day highs, follows with a trailing stop |
| Leaders | Every Monday into the strongest coins of the past month |
| Memory | Buys when similar situations went up in the past, and keeps learning |
| Monkey | Buys at random: the control group |
| Breakout | Buys or shorts when a price breaks out of its last 20 four-hour candles (added 28 December 2026) |

Blocked trades are followed as ghosts, so the Guard gets a score too.

## No server

`engine.js` is deterministic: the same candles always give the same trades. The page fetches every hour since the launch (27 December 2026) and works through them, so nothing is missed while it is closed.

`now.js` writes the line under each desk that says what it is doing or waiting for. It only reads the desks.

**After the launch, don't change `engine.js`, `breakout.js` or `memory.json`.** That would rewrite the live history. Put a new idea in a new desk with its own start date.

## The score

Settings were chosen on 2023 and 2024. Then one run on 2025 to 26 December 2026, after fees (0.10%) and slippage (0.05%) per side:

| | Tuning | Exam | Worst dip in exam | Beats 200 monkeys (exam) |
| --- | --- | --- | --- | --- |
| Trend | +46.9% | +5.3% | −15.4% | 100% |
| Leaders | +65.7% | −5.5% | −24.8% | 100% |
| Memory | +34.5% | −23.9% | −43.4% | 92% |
| Monkey (this one) | +6.6% | −44.5% | −48.4% | |
| Breakout | +71.6% | −39.7% | −49.8% | 53% of 200 coin-flip desks |
| Holding BTC | +304.0% | −46.8% | −67.2% | |

Trend and Leaders won the exam mostly by waiting in cash in a falling market. In the rising years holding BTC beat them all. A fifth idea, buying dips, lost money in every variant on the tuning years and was dropped.

**Breakout failed its exam.** Its rules come from a public LuxAlgo demo and were copied, not tuned. In the exam years it did no better than flipping a coin, and both its longs and its shorts lost money. It has its own engine file, so it can't affect the other desks.

For the first four desks about 12 variants were tried on the tuning years, which makes those scores too kind. The coins are ones that still trade today, which flatters old results a little.

## Tools

```
node tools/backtest.mjs <cache folder>   # downloads prices, about a minute to run, writes results.json
node tools/backtest-breakout.mjs <cache folder>   # writes results-breakout.json
node tools/test.mjs <cache folder>
```

Prices come from Binance's public market data. A learning project, not financial advice.
