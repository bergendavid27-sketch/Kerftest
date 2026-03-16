/* ═══════════════════════════════════════════════════════
   FABER · KerfTest — Optimizer Engine
   ═══════════════════════════════════════════════════════ */

'use strict';

const Optimizer = (() => {

  /**
   * Main optimization entry point.
   * @param {Array}  pieces    [{length, qty}]
   * @param {Array}  stocks    [{length, qty}]  qty=0 means unlimited
   * @param {number} kerf      saw kerf in mm
   * @param {number} minLength minimum usable piece length
   * @returns {Object} result
   */
  function optimize(pieces, stocks, kerf, minLength) {
    // 1. Expand pieces to individual lengths
    let allPieces = [];
    for (const p of pieces) {
      for (let i = 0; i < p.qty; i++) {
        allPieces.push({ length: p.length, original: p.length, tag: null });
      }
    }

    // 2. Apply minimum length rules
    const warnings = [];
    allPieces = applyMinLengthRules(allPieces, minLength, warnings);

    // 3. Sort pieces descending (first-fit-decreasing)
    allPieces.sort((a, b) => b.length - a.length);

    // 4. Sort stocks descending
    const sortedStocks = [...stocks].sort((a, b) => b.length - a.length);

    // 5. Bin-pack using FFD
    const bins = packFFD(allPieces, sortedStocks, kerf);

    if (!bins) {
      return { error: 'Stukken passen niet in de beschikbare balken.' };
    }

    // 6. Calculate stats
    const totalCuts = bins.reduce((s, b) => s + Math.max(0, b.cuts.length - 1), 0);
    const totalWaste = bins.reduce((s, b) => s + b.waste, 0);
    const totalBeamLength = bins.reduce((s, b) => s + b.stockLength, 0);
    const wastePercent = totalBeamLength > 0
      ? Math.round((totalWaste / totalBeamLength) * 100)
      : 0;

    return {
      bins,
      warnings,
      stats: {
        totalBeams: bins.length,
        totalCuts,
        totalWaste: Math.round(totalWaste),
        wastePercent,
        totalBeamLength: Math.round(totalBeamLength),
      }
    };
  }

  /**
   * Apply 650mm minimum usable length rules.
   * Option A: combine short pieces if combined >= minLength
   * Option B: extend piece to minLength
   */
  function applyMinLengthRules(pieces, minLength, warnings) {
    const short = pieces.filter(p => p.length < minLength);
    const long  = pieces.filter(p => p.length >= minLength);

    if (short.length === 0) return pieces;

    const result = [...long];
    const remaining = [...short];

    // Option A: try to combine pairs
    let combinedCount = 0;
    outer: while (remaining.length >= 2) {
      for (let i = 0; i < remaining.length; i++) {
        for (let j = i + 1; j < remaining.length; j++) {
          const combined = remaining[i].length + remaining[j].length;
          if (combined >= minLength) {
            result.push({
              length: combined,
              original: combined,
              tag: 'combined',
              sources: [remaining[i].original, remaining[j].original],
            });
            combinedCount++;
            remaining.splice(j, 1);
            remaining.splice(i, 1);
            continue outer;
          }
        }
      }
      // No more pairs can be combined
      break;
    }

    if (combinedCount > 0) {
      warnings.push({
        type: 'combined',
        message: `${combinedCount} stuk${combinedCount > 1 ? 'ken' : ''} samengevoegd om minimale lengte van ${minLength} mm te halen.`,
      });
    }

    // Option B: extend remaining short pieces
    let extendedCount = 0;
    for (const p of remaining) {
      result.push({
        length: minLength,
        original: p.original,
        tag: 'extended',
      });
      extendedCount++;
    }

    if (extendedCount > 0) {
      warnings.push({
        type: 'extended',
        message: `${extendedCount} stuk${extendedCount > 1 ? 'ken' : ''} verlengd naar minimale lengte van ${minLength} mm.`,
      });
    }

    // Re-sort
    result.sort((a, b) => b.length - a.length);
    return result;
  }

  /**
   * First-Fit Decreasing bin packing.
   * Returns array of bins, each with { stockLength, cuts[], waste }
   * cuts = [{ length, tag, sources }]
   */
  function packFFD(pieces, stocks, kerf) {
    const bins = [];
    const remaining = [...pieces];

    // Track how many of each stock we've used
    const stockUsage = stocks.map(() => 0);

    while (remaining.length > 0) {
      // Try to fit into existing bins first
      let placed = false;
      for (const bin of bins) {
        if (tryFitIntoBin(bin, remaining[0], kerf)) {
          remaining.shift();
          placed = true;
          break;
        }
      }

      if (!placed) {
        // Open a new bin with the best-fitting stock
        const piece = remaining[0];
        let stockIdx = -1;

        for (let si = 0; si < stocks.length; si++) {
          const stock = stocks[si];
          const unlimited = stock.qty === 0;
          const hasStock = unlimited || stockUsage[si] < stock.qty;
          if (hasStock && stock.length >= piece.length) {
            // Prefer smallest stock that fits
            if (stockIdx === -1 || stock.length < stocks[stockIdx].length) {
              stockIdx = si;
            }
          }
        }

        if (stockIdx === -1) {
          // No stock fits this piece — try largest available
          for (let si = 0; si < stocks.length; si++) {
            const stock = stocks[si];
            const unlimited = stock.qty === 0;
            const hasStock = unlimited || stockUsage[si] < stock.qty;
            if (hasStock) {
              if (stockIdx === -1 || stock.length > stocks[stockIdx].length) {
                stockIdx = si;
              }
            }
          }
        }

        if (stockIdx === -1) return null; // no stock available

        const newBin = {
          stockLength: stocks[stockIdx].length,
          stockIdx,
          cuts: [],
          remaining: stocks[stockIdx].length,
        };

        stockUsage[stockIdx]++;
        bins.push(newBin);

        if (tryFitIntoBin(newBin, remaining[0], kerf)) {
          remaining.shift();
        } else {
          // Piece doesn't fit even in a fresh bin (too long)
          return null;
        }
      }
    }

    // Calculate waste for each bin
    for (const bin of bins) {
      bin.waste = bin.remaining;
      bin.usedLength = bin.cuts.reduce((s, c, i) =>
        s + c.length + (i < bin.cuts.length - 1 ? kerf : 0), 0);
    }

    return bins;
  }

  function tryFitIntoBin(bin, piece, kerf) {
    const needed = piece.length + (bin.cuts.length > 0 ? kerf : 0);
    if (bin.remaining >= needed) {
      bin.remaining -= needed;
      bin.cuts.push({ ...piece });
      return true;
    }
    return false;
  }

  return { optimize };
})();
