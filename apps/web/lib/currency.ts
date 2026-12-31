export async function getNgnExchangeRate(currencyCode: string): Promise<number> {
  if (currencyCode === "NGN") return 1;
  const response = await fetch("https://open.er-api.com/v6/latest/NGN", {
    next: { revalidate: 3600 },
    headers: { Accept: "application/json" },
  });
  if (!response.ok) throw new Error("Currency rates are temporarily unavailable. Please try again shortly.");
  const data = await response.json() as { result?: string; rates?: Record<string, number> };
  const rate = data.result === "success" ? Number(data.rates?.[currencyCode]) : NaN;
  if (!Number.isFinite(rate) || rate <= 0) {
    throw new Error("A valid exchange rate for " + currencyCode + " is not currently available.");
  }
  return rate;
}

export const convertFromNgn = (amount: number, rate: number) => amount * rate;
export const convertToNgn = (amount: number, rate: number) => amount / rate;
