# N Kafe - Quản lý quán cà phê

Ứng dụng quản lý quán cà phê chạy bằng Google Apps Script và Google Sheets.

## Chức năng

- Đăng nhập, phiên đăng nhập và đăng xuất
- Tổng quan doanh thu, đơn hàng, khách hàng và cảnh báo tồn kho
- Bán hàng / POS với giỏ hàng, thuế, khách hàng và thanh toán
- Quản lý sản phẩm, nhân viên và khách hàng
- Điều chỉnh tồn kho và nhật ký kho
- Báo cáo doanh thu theo khoảng ngày

## Triển khai trên Google Apps Script

1. Tạo một Google Sheets mới. Chép ID spreadsheet từ URL:
   `https://docs.google.com/spreadsheets/d/SPREADSHEET_ID/edit`
2. Mở **Extensions / Apps Script** trong spreadsheet.
3. Tạo file `Code.gs` với nội dung file [Code.gs](./Code.gs).
4. Tạo file `Index.html` với nội dung file [Index.html](./Index.html).
5. ID Google Sheets đã được gắn trực tiếp trong `Code.gs` tại hằng `SPREADSHEET_ID`. Không bắt buộc cấu hình Script Property.
6. Nếu muốn dùng sheet khác, mở **Project Settings** và thêm Script Property:
   - `SPREADSHEET_ID` = ID Google Sheets ở bước 1
7. Chọn **Deploy / New deployment / Web app**
   - Execute as: Me
   - Who has access: Anyone
8. Mở URL web app.

Tài khoản demo:

- Tài khoản: `admin`
- Mật khẩu: `admin123`

Lần mở đầu, ứng dụng tự tạo các sheet dữ liệu và sản phẩm demo.
