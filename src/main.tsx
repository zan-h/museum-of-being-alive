import { useLocalRoom } from './exhibits/localRoom';
import { lazy, StrictMode, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import museum from '../museum.config.json';
import { collection, collectionError } from './exhibits/collection';
import { Rooms } from './visit/Rooms';
import './index.css';

const Studio = lazy(() => import('./App'));
const Create = lazy(() => import('./create/Create'));
const Visit = lazy(() => import('./visit/Visit'));
const { pathname, hash } = window.location;
const room = collection.find(entry => pathname === '/museum/' + entry.slug);
const studio = pathname === '/studio' || hash.startsWith('#exhibit=');
const create = pathname === '/create';
const title = create ? 'Create a room' : studio ? 'Specimen lab' : room?.title;
document.title = title ? title + ' · ' + museum.name : museum.name;

function Museum() {
  if (create) return <Create />;
  if (studio) return <Studio />;
  return <Gallery />;
}

function Gallery() {
  const slug = pathname.match(/^\/museum\/([^/]+)$/)?.[1];
  const local = useLocalRoom(slug);
  if (local === undefined) return <div className="grid h-full place-items-center" role="status">Opening…</div>;
  if (slug && local) {
    document.title = local.room.title + ' · ' + museum.name;
    return <Visit key={local.revision} room={local.room} />;
  }
  if (room) return <Visit room={room} />;
  const rooms = !local ? collection : collection.some(entry => entry.slug === local.room.slug)
    ? collection.map(entry => entry.slug === local.room.slug ? local.room : entry)
    : [local.room, ...collection];
  return (
    <main className="museum-foyer" id="museum">
      {collectionError ? (
        <p className="museum-error" role="alert">{collectionError}</p>
      ) : (
        <Rooms rooms={rooms} name={museum.name} />
      )}
      {import.meta.env.DEV && <nav aria-label="Creator tools">
        <a href="/create">Create a room ↗</a>
        <a href="/studio">Specimen lab ↗</a>
      </nav>}
    </main>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Suspense fallback={<div className="grid h-full place-items-center" role="status">Opening…</div>}>
      <Museum />
    </Suspense>
  </StrictMode>
);
