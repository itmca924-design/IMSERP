import { Pipe, PipeTransform } from '@angular/core';

@Pipe({
  name: 'filterOptions',
  standalone: true,
  pure: true
})
export class FilterOptionsPipe implements PipeTransform {
  transform<T extends Record<string, any>>(
    items: readonly T[] | null | undefined,
    searchText: string | null | undefined,
    fields: string[],
    selectedValue?: any,
    valueKey = 'id'
  ): T[] {
    if (!items || items.length === 0) return [];
    const term = (searchText || '').trim().toLowerCase();
    if (!term) return items as T[];

    return items.filter(item => {
      if (selectedValue !== undefined && selectedValue !== null && selectedValue !== '' && item[valueKey] === selectedValue) {
        return true;
      }
      return fields.some(f => {
        const val = item[f];
        return val !== null && val !== undefined && String(val).toLowerCase().includes(term);
      });
    });
  }
}
