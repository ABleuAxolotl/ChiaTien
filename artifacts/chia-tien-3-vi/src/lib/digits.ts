// Hiện số tiền có dấu chấm hàng nghìn (1000000 -> 1.000.000), còn dữ liệu vẫn chỉ là chữ số.
export const withDots = (digits: string) => digits.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
export const onlyDigits = (text: string) => text.replace(/\D/g, '').slice(0, 15);
