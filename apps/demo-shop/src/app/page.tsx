import Link from "next/link";

export default function HomePage() {
  return (
    <main style={{ padding: 32 }}>
      <h1>Seatly demo shop</h1>
      <p>
        Work in progress. See the <Link href="/dev/stadium">stadium development page</Link>.
      </p>
    </main>
  );
}
