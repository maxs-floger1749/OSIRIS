import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const data = path.join(root, '.osiris_data');

const capabilities = [
  ['Интеллект и рассуждение', 'partial'],
  ['Исследование', 'partial'],
  ['Проверка знаний', 'foundation'],
  ['Долговременная память', 'foundation'],
  ['Автономные задачи', 'partial'],
  ['Самостоятельное планирование', 'partial'],
  ['Лаборатория разработки', 'foundation'],
  ['Создание патчей', 'not_implemented'],
  ['Автоматическое тестирование', 'partial'],
  ['Безопасное внедрение', 'not_implemented'],
  ['Откат изменений', 'not_implemented'],
  ['Голосовой интерфейс', 'not_implemented'],
  ['Зрение и анализ изображений', 'not_implemented'],
  ['Управление инструментами', 'partial'],
  ['Мультиагентная система', 'not_implemented'],
  ['Автоматическое создание навыков', 'not_implemented'],
  ['Каталог инструментов', 'foundation'],
  ['Память экспериментов', 'foundation'],
  ['Выбор модели по задаче', 'not_implemented'],
  ['Поиск уязвимостей', 'not_implemented'],
  ['Мониторинг Android', 'partial'],
  ['API-интеграции', 'not_implemented'],
  ['Цели и расписание', 'not_implemented'],
  ['Оценка качества интеллекта', 'not_implemented'],
  ['Самостоятельное улучшение', 'not_implemented']
].map(([name, status], index) => ({
  id: index + 1,
  name,
  status,
  requiresImplementation: status !== 'partial'
}));

const result = {
  updatedAt: new Date().toISOString(),
  project: 'OSIRIS Evolution',
  capabilities,
  note: 'Статусы описывают наличие основы, а не гарантируют полноценную работу функции.'
};

fs.writeFileSync(
  path.join(data, 'osiris-capabilities.json'),
  JSON.stringify(result, null, 2)
);

console.log('Возможностей в реестре:', capabilities.length);
console.log('Полностью реализованных не заявляем без тестирования.');
