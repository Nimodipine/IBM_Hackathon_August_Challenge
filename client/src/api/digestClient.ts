export async function fetchDigest(start: string, end: string): Promise<string> {
  const res = await fetch(
    `http://localhost:3001/api/digest?start=${start}&end=${end}`,
  );

  if (!res.ok) {
    throw new Error(`Failed to fetch digest (${res.status})`);
  }

  const data = await res.json();
  return data.digest as string;
}
