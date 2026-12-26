# Bật đăng nhập và đồng bộ

1. Vào https://console.firebase.google.com, tạo một dự án (gói Spark miễn phí).
2. Authentication > Get started > Sign-in method: bật **Google**.
3. Authentication > Settings > Authorized domains: thêm `TEN-GITHUB-CUA-BAN.github.io`.
4. Firestore Database > Create database (production mode). Mở tab **Rules**, dán nội dung file `firestore.rules`, bấm **Publish**.
5. Project settings > Your apps > biểu tượng Web `</>`: đăng ký app, chép `apiKey`, `authDomain`, `projectId`, `appId`
   vào `artifacts/chia-tien-3-vi/src/lib/firebaseConfig.ts`, rồi đưa lên GitHub.

Lưu ý: tài khoản đầu tiên đăng nhập trên một trình duyệt sẽ nhận dữ liệu đang có trên trình duyệt đó.
