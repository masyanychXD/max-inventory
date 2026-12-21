import { useEffect, useMemo, useState } from "react";
import { createClient, SupabaseClient } from "@supabase/supabase-js";
import {
  Search, Plus, Minus, Pencil, Trash2, Package, Boxes, RefreshCw,
  X, Check, AlertCircle, Wifi, WifiOff, SlidersHorizontal
} from "lucide-react";

type Item = {
  id: string;
  name: string;
  quantity: number;
  category: string;
  room: string;
  note: string;
  created_at: string;
  updated_at: string;
};

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const anon = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
const supabase: SupabaseClient | null =
  url && anon ? createClient(url, anon) : null;

const categories = ["Мебель", "Техника", "Канцелярия", "Оборудование", "Расходники", "Без категории"];
const rooms = ["14 ауд.", "14А ауд.", "22 ауд.", "21 ауд."];

export default function App() {
  const [items, setItems] = useState<Item[]>([]);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("Все");
  const [modal, setModal] = useState(false);
  const [editing, setEditing] = useState<Item | null>(null);
  const [name, setName] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [itemCategory, setItemCategory] = useState("Без категории");
  const [room, setRoom] = useState("");
  const [note, setNote] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [connected, setConnected] = useState(false);
  const [showFilters, setShowFilters] = useState(false);

  async function loadItems() {
    if (!supabase) { setLoading(false); return; }
    const { data, error } = await supabase
      .from("inventory_items").select("*").order("name", { ascending: true });
    if (error) setError(error.message);
    else setItems((data ?? []) as Item[]);
    setLoading(false);
  }

  useEffect(() => {
    if (!supabase) { setLoading(false); return; }
    loadItems();
    const channel = supabase.channel("inventory-live")
      .on("postgres_changes", { event: "*", schema: "public", table: "inventory_items" }, () => {
        loadItems();
      })
      .subscribe((status) => setConnected(status === "SUBSCRIBED"));
    return () => { supabase.removeChannel(channel); };
  }, []);

  const filtered = useMemo(() => items.filter((item) => {
    const matchesText = `${item.name} ${item.category} ${item.room} ${item.note}`.toLowerCase().includes(query.toLowerCase());
    const matchesCategory = category === "Все" || item.category === category;
    return matchesText && matchesCategory;
  }), [items, query, category]);

  const totalUnits = items.reduce((sum, item) => sum + item.quantity, 0);
  const categoryOptions = ["Все", ...Array.from(new Set(items.map(i => i.category))).sort()];

  function openAdd() {
    setEditing(null); setName(""); setQuantity("1");
    setItemCategory("Без категории"); setRoom(""); setNote(""); setError(""); setModal(true);
  }
  function openEdit(item: Item) {
    setEditing(item); setName(item.name); setQuantity(String(item.quantity));
    setItemCategory(item.category); setRoom(item.room ?? ""); setNote(item.note); setError(""); setModal(true);
  }

  async function saveItem(e: React.FormEvent) {
    e.preventDefault();
    if (!supabase) return;
    const cleanName = name.trim();
    const parsedQuantity = Number(quantity);
    if (!cleanName) { setError("Укажи название предмета."); return; }
    if (!room) { setError("Выбери помещение."); return; }
    if (!Number.isInteger(parsedQuantity) || parsedQuantity < 0) { setError("Количество должно быть целым числом от 0."); return; }
    setSaving(true); setError("");
    const payload = { name: cleanName, quantity: parsedQuantity, category: itemCategory, room, note: note.trim(), updated_at: new Date().toISOString() };
    const result = editing
      ? await supabase.from("inventory_items").update(payload).eq("id", editing.id)
      : await supabase.from("inventory_items").insert(payload);
    setSaving(false);
    if (result.error) { setError(result.error.message); return; }
    setModal(false); await loadItems();
  }

  async function changeQuantity(item: Item, amount: number) {
    if (!supabase) return;
    const { error } = await supabase.rpc("change_inventory_quantity", { item_id: item.id, amount });
    if (error) setError(error.message);
  }

  async function deleteItem(item: Item) {
    if (!supabase || !window.confirm(`Удалить «${item.name}» из инвентаря?`)) return;
    const { error } = await supabase.from("inventory_items").delete().eq("id", item.id);
    if (error) setError(error.message);
    else await loadItems();
  }

  if (!supabase) {
    return <main className="setup-screen">
      <div className="setup-card">
        <div className="brand-icon"><Package size={28}/></div>
        <h1>Почти готово!</h1>
        <p>Приложение уже собрано. Осталось подключить облачную базу Supabase.</p>
        <ol>
          <li>Создай проект в Supabase.</li>
          <li>Выполни SQL из файла <b>supabase/setup.sql</b>.</li>
          <li>Скопируй URL проекта и anon key в файл <b>.env</b>.</li>
          <li>Перезапусти приложение.</li>
        </ol>
        <p className="muted">Подробная инструкция находится в README.md.</p>
      </div>
    </main>;
  }

  return <main className="app-shell">
    <header className="topbar">
      <div className="brand">
        <div className="brand-icon"><Package size={23}/></div>
        <div><div className="eyebrow">ОБЩИЙ ДОСТУП</div><h1>Инвентарь аудитории</h1></div>
      </div>
      <button className="icon-button refresh" onClick={loadItems} aria-label="Обновить"><RefreshCw size={19}/></button>
    </header>

    <section className="summary">
      <div className="summary-main">
        <span className="summary-label">Всего предметов</span>
        <strong>{totalUnits.toLocaleString("ru-RU")}</strong>
        <span className="summary-foot">{items.length} {plural(items.length, "позиция", "позиции", "позиций")} в учёте</span>
      </div>
      <div className="summary-art"><Boxes size={54} strokeWidth={1.35}/></div>
    </section>

    <div className="sync-line">
      <span className={`sync-dot ${connected ? "online" : ""}`}></span>
      {connected ? "Синхронизация включена" : "Подключаем синхронизацию…"}
      <span className="sync-note">Изменения общие для всех</span>
    </div>

    <section className="toolbar">
      <div className="searchbox"><Search size={18}/><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Найти инвентарь…"/></div>
      <button className={`filter-button ${showFilters ? "active" : ""}`} onClick={() => setShowFilters(!showFilters)}><SlidersHorizontal size={18}/></button>
    </section>
    {showFilters && <div className="filters">
      {categoryOptions.map(c => <button key={c} className={`chip ${category === c ? "selected" : ""}`} onClick={() => setCategory(c)}>{c}</button>)}
    </div>}

    <div className="section-heading"><div><h2>Список инвентаря</h2><span>{filtered.length} позиций</span></div><button className="add-button" onClick={openAdd}><Plus size={18}/> Добавить</button></div>

    {error && <div className="error-banner"><AlertCircle size={17}/><span>{error}</span><button onClick={() => setError("")}><X size={16}/></button></div>}

    {loading ? <div className="loading"><RefreshCw className="spin" size={22}/> Загружаем инвентарь…</div> :
      filtered.length === 0 ? <div className="empty">
        <div className="empty-icon"><Package size={30}/></div>
        <b>{query || category !== "Все" ? "Ничего не найдено" : "Пока нет инвентаря"}</b>
        <span>{query || category !== "Все" ? "Попробуй изменить поиск или фильтр." : "Добавь первую позицию, чтобы начать учёт."}</span>
        {!query && category === "Все" && <button className="add-button" onClick={openAdd}><Plus size={18}/> Добавить предмет</button>}
      </div> :
      <div className="item-list">
        {filtered.map(item => <article className="item-card" key={item.id}>
          <div className="item-top">
            <div className="item-symbol"><Package size={21}/></div>
            <div className="item-info"><h3>{item.name}</h3><span className="category-tag">{item.category}</span><span className="room-tag">{item.room || "Помещение не указано"}</span>{item.note && <p>{item.note}</p>}</div>
            <button className="more-button" onClick={() => openEdit(item)} aria-label="Редактировать"><Pencil size={17}/></button>
          </div>
          <div className="item-bottom">
            <span className="quantity-label">Количество</span>
            <div className="counter">
              <button onClick={() => changeQuantity(item, -1)} disabled={item.quantity <= 0} aria-label="Уменьшить"><Minus size={17}/></button>
              <strong>{item.quantity}</strong>
              <button onClick={() => changeQuantity(item, 1)} aria-label="Увеличить"><Plus size={17}/></button>
            </div>
            <button className="delete-button" onClick={() => deleteItem(item)} aria-label="Удалить"><Trash2 size={17}/></button>
          </div>
        </article>)}
      </div>
    }

    <footer><span><Wifi size={14}/> Общая база данных</span><span>Инвентарь аудитории</span></footer>

    {modal && <div className="modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) setModal(false); }}>
      <form className="modal" onSubmit={saveItem}>
        <div className="modal-head"><div><span className="eyebrow">{editing ? "ИЗМЕНЕНИЕ ЗАПИСИ" : "НОВАЯ ПОЗИЦИЯ"}</span><h2>{editing ? "Редактировать" : "Добавить инвентарь"}</h2></div><button type="button" className="icon-button" onClick={() => setModal(false)}><X size={20}/></button></div>
        <label>Название предмета<input autoFocus maxLength={100} value={name} onChange={e => setName(e.target.value)} placeholder="Например, проектор" /></label>
        <div className="form-row">
          <label>Количество<input type="number" min="0" step="1" value={quantity} onChange={e => setQuantity(e.target.value)}/></label>
          <label>Категория<select value={itemCategory} onChange={e => setItemCategory(e.target.value)}>{categories.map(c => <option key={c}>{c}</option>)}</select></label>
        </div>
        <label>Помещение<select required value={room} onChange={e => setRoom(e.target.value)}><option value="" disabled>Выбери помещение</option>{rooms.map(r => <option key={r} value={r}>{r}</option>)}</select></label>
        <label>Примечание <span className="optional">(необязательно)</span><textarea rows={3} maxLength={300} value={note} onChange={e => setNote(e.target.value)} placeholder="Например, хранится в шкафу № 2"/></label>
        {error && <div className="form-error">{error}</div>}
        <button className="submit-button" disabled={saving}>{saving ? "Сохраняем…" : <><Check size={18}/> {editing ? "Сохранить изменения" : "Добавить в инвентарь"}</>}</button>
        {editing && <button type="button" className="delete-modal" onClick={() => { setModal(false); deleteItem(editing); }}><Trash2 size={16}/> Удалить позицию</button>}
      </form>
    </div>}
  </main>;
}

function plural(n: number, one: string, few: string, many: string) {
  const n10 = n % 10, n100 = n % 100;
  if (n10 === 1 && n100 !== 11) return one;
  if (n10 >= 2 && n10 <= 4 && (n100 < 12 || n100 > 14)) return few;
  return many;
}
