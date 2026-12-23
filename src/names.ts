/**
 * Chữ in trên bao và tên đầy đủ của bao. Trên cây chỉ thấy chữ ngắn, bấm mở mới hiện tên đầy đủ.
 * Muốn đổi tên thì sửa thẳng ở đây. Tên không phụ thuộc mệnh giá nên không lộ giá trị bao.
 */
export const BAGS: { word: string; names: string[] }[] = [
  { word: 'Phúc', names: ['Hồng Phúc', 'Hạnh Phúc', 'Vạn Phúc', 'Ngũ Phúc', 'Phúc Lộc', 'Phúc Đức'] },
  { word: 'Lộc', names: ['Phát Lộc', 'Đắc Lộc', 'Lộc Xuân', 'Tấn Lộc', 'Lộc Biếc', 'Lộc Trời'] },
  { word: 'Thọ', names: ['Trường Thọ', 'Phúc Thọ', 'Vạn Thọ', 'Thọ Khang', 'Diên Thọ', 'Tăng Thọ'] },
  { word: 'Tài', names: ['Phát Tài', 'Thần Tài', 'Tài Lộc', 'Tấn Tài', 'Chiêu Tài', 'Tài Vượng'] },
  { word: 'An', names: ['Bình An', 'An Khang', 'An Lạc', 'An Nhiên', 'An Yên', 'An Thịnh'] },
  { word: 'Xuân', names: ['Tân Xuân', 'Khai Xuân', 'Xuân Sang', 'Mừng Xuân', 'Nghênh Xuân', 'Du Xuân'] },
];

/** Các bao cùng chữ lấy lần lượt từng tên, nên không trùng nhau khi mỗi chữ có tối đa 6 bao. */
export function bagName(packs: readonly { id: number; look: number }[], id: number): string {
  const look = packs.find((p) => p.id === id)!.look;
  const { names } = BAGS[look % BAGS.length];
  const nth = packs.filter((p) => p.look === look && p.id < id).length;
  return names[nth % names.length];
}
