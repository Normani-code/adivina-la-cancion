import { initFirebase } from './firebase.js';
import * as firestore from 'firebase/firestore';

export const isMock = () => localStorage.getItem('use_mock_db') === 'true';

const DB_PREFIX = 'mockdb:';
const channel = new BroadcastChannel('musica-guest-wili-channel');

class MockDocRef {
  constructor(path) {
    this.path = path;
    this.id = path.split('/').pop();
  }
}

class MockCollectionRef {
  constructor(path) {
    this.path = path;
    this.id = path.split('/').pop();
  }
}

class MockQuery {
  constructor(collectionRef, constraints) {
    this.collectionRef = collectionRef;
    this.constraints = constraints;
    this.path = collectionRef.path;
  }
}

// Helper to construct paths
export function doc(db, ...args) {
  if (isMock()) {
    const segments = args.filter(Boolean);
    const path = segments.join('/');
    return new MockDocRef(path);
  }
  return firestore.doc(db, ...args);
}

export function collection(db, ...args) {
  if (isMock()) {
    const segments = args.filter(Boolean);
    const path = segments.join('/');
    return new MockCollectionRef(path);
  }
  return firestore.collection(db, ...args);
}

export function query(collectionRef, ...constraints) {
  if (isMock()) {
    return new MockQuery(collectionRef, constraints);
  }
  return firestore.query(collectionRef, ...constraints);
}

export function orderBy(field, direction = 'asc') {
  if (isMock()) {
    return { type: 'orderBy', field, direction };
  }
  return firestore.orderBy(field, direction);
}

export function serverTimestamp() {
  if (isMock()) {
    return { _type: 'serverTimestamp' };
  }
  return firestore.serverTimestamp();
}

function replaceServerTimestamps(obj) {
  if (!obj || typeof obj !== 'object') return;
  for (const key in obj) {
    if (obj[key] && obj[key]._type === 'serverTimestamp') {
      obj[key] = Date.now();
    } else if (typeof obj[key] === 'object') {
      replaceServerTimestamps(obj[key]);
    }
  }
}

// Local snapshot trigger function
const activeListeners = new Set();

function triggerLocalListeners(path) {
  for (const listener of activeListeners) {
    if (listener.type === 'doc' && listener.path === path) {
      listener.trigger();
    } else if (listener.type === 'collection' && path.startsWith(listener.path + '/')) {
      listener.trigger();
    }
  }
}

// Listen to BroadcastChannel messages from other tabs
channel.onmessage = (event) => {
  const { type, path } = event.data;
  if (type === 'update') {
    triggerLocalListeners(path);
  }
};

// Listen to native window storage events for instant cross-tab updates
window.addEventListener('storage', (event) => {
  if (isMock() && event.key && event.key.startsWith(DB_PREFIX)) {
    const path = event.key.substring(DB_PREFIX.length);
    triggerLocalListeners(path);
  }
});

class MockDocumentSnapshot {
  constructor(path, data) {
    this.path = path;
    this._data = data;
    this.id = path.split('/').pop();
    this.exists = () => !!data;
  }
  data() {
    return this._data ? JSON.parse(JSON.stringify(this._data)) : undefined;
  }
}

class MockQuerySnapshot {
  constructor(docs) {
    this.docs = docs;
    this.forEach = (callback) => {
      this.docs.forEach(callback);
    };
  }
}

export async function setDoc(docRef, data, options = {}) {
  if (isMock()) {
    const key = DB_PREFIX + docRef.path;
    let finalData = { ...data };
    
    if (options.merge) {
      const existingRaw = localStorage.getItem(key);
      if (existingRaw) {
        try {
          const existing = JSON.parse(existingRaw);
          finalData = { ...existing, ...data };
        } catch (e) {}
      }
    }
    
    replaceServerTimestamps(finalData);
    localStorage.setItem(key, JSON.stringify(finalData));
    
    channel.postMessage({ type: 'update', path: docRef.path });
    triggerLocalListeners(docRef.path);
    return;
  }
  return firestore.setDoc(docRef, data, options);
}

export async function updateDoc(docRef, data) {
  if (isMock()) {
    const key = DB_PREFIX + docRef.path;
    let finalData = {};
    const existingRaw = localStorage.getItem(key);
    if (existingRaw) {
      try {
        finalData = JSON.parse(existingRaw);
      } catch (e) {}
    }
    
    // Merge fields
    for (const k in data) {
      if (k.includes('.')) {
        const parts = k.split('.');
        let cur = finalData;
        for (let i = 0; i < parts.length - 1; i++) {
          if (!cur[parts[i]]) cur[parts[i]] = {};
          cur = cur[parts[i]];
        }
        cur[parts[parts.length - 1]] = data[k];
      } else {
        finalData[k] = data[k];
      }
    }
    
    replaceServerTimestamps(finalData);
    localStorage.setItem(key, JSON.stringify(finalData));
    
    channel.postMessage({ type: 'update', path: docRef.path });
    triggerLocalListeners(docRef.path);
    return;
  }
  return firestore.updateDoc(docRef, data);
}

function getDocSync(docRef) {
  const key = DB_PREFIX + docRef.path;
  const dataRaw = localStorage.getItem(key);
  const data = dataRaw ? JSON.parse(dataRaw) : null;
  return new MockDocumentSnapshot(docRef.path, data);
}

export async function getDoc(docRef) {
  if (isMock()) {
    return getDocSync(docRef);
  }
  return firestore.getDoc(docRef);
}

function getCollectionDocs(collectionPath) {
  const docs = [];
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (key && key.startsWith(DB_PREFIX + collectionPath + '/')) {
      const docPath = key.substring(DB_PREFIX.length);
      const subSegments = docPath.substring(collectionPath.length + 1).split('/');
      if (subSegments.length === 1) {
        try {
          const data = JSON.parse(localStorage.getItem(key));
          docs.push(new MockDocumentSnapshot(docPath, data));
        } catch (e) {}
      }
    }
  }
  return docs;
}

function getDocsSync(queryOrCollection) {
  const collectionPath = queryOrCollection.path;
  let docs = getCollectionDocs(collectionPath);
  
  if (queryOrCollection instanceof MockQuery) {
    const orderByConstraint = queryOrCollection.constraints.find(c => c && c.type === 'orderBy');
    if (orderByConstraint) {
      const { field, direction } = orderByConstraint;
      docs.sort((a, b) => {
        const valA = a.data() ? a.data()[field] : undefined;
        const valB = b.data() ? b.data()[field] : undefined;
        if (valA === undefined) return 1;
        if (valB === undefined) return -1;
        if (valA < valB) return direction === 'asc' ? -1 : 1;
        if (valA > valB) return direction === 'asc' ? 1 : -1;
        return 0;
      });
    }
  }
  return new MockQuerySnapshot(docs);
}

export async function getDocs(queryOrCollection) {
  if (isMock()) {
    return getDocsSync(queryOrCollection);
  }
  return firestore.getDocs(queryOrCollection);
}

export function onSnapshot(docOrQuery, callback) {
  if (isMock()) {
    const path = docOrQuery.path;
    const type = (docOrQuery instanceof MockDocRef) ? 'doc' : 'collection';
    
    const trigger = () => {
      if (type === 'doc') {
        const snap = getDocSync(docOrQuery);
        callback(snap);
      } else {
        const snap = getDocsSync(docOrQuery);
        callback(snap);
      }
    };
    
    const listener = {
      type,
      path,
      trigger,
      callback
    };
    
    activeListeners.add(listener);
    
    // Initial call
    trigger();
    
    // Return unsubscribe function
    return () => {
      activeListeners.delete(listener);
    };
  }
  return firestore.onSnapshot(docOrQuery, callback);
}

export async function deleteDoc(docRef) {
  if (isMock()) {
    const key = DB_PREFIX + docRef.path;
    localStorage.removeItem(key);
    channel.postMessage({ type: 'update', path: docRef.path });
    triggerLocalListeners(docRef.path);
    return;
  }
  return firestore.deleteDoc(docRef);
}
