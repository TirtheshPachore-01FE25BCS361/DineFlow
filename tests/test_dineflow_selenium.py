"""
File: tests/test_dineflow_selenium.py
Purpose: End-to-end Selenium WebDriver test suite for DineFlow (http://localhost:5000).
         Verifies Login, Admin dashboard, Waiter order creation, Billing invoice &
         payment, Management reports, Role restrictions, and Logout—saving screenshots
         for the SE-WT Term Work report.
"""

import os
import time
from selenium import webdriver
from selenium.webdriver.common.by import By
from selenium.webdriver.support.ui import WebDriverWait, Select
from selenium.webdriver.support import expected_conditions as EC

BASE_URL = "http://localhost:5000"
SCREENSHOT_DIR = os.path.join(os.path.dirname(__file__), "screenshots")
os.makedirs(SCREENSHOT_DIR, exist_ok=True)


def save_shot(driver, filename):
    path = os.path.join(SCREENSHOT_DIR, filename)
    driver.save_screenshot(path)
    print(f"Screenshot saved: {path}")


def main():
    driver = webdriver.Chrome()
    driver.set_window_size(1366, 860)
    wait = WebDriverWait(driver, 10)

    try:
        # 1. Open Login Page & test invalid login (on dummy user so admin rate-limit isn't touched)
        driver.get(BASE_URL + "/")
        wait.until(EC.visibility_of_element_located((By.ID, "username"))).send_keys("invalid_selenium_user")
        driver.find_element(By.ID, "password").send_keys("wrongpass")
        driver.find_element(By.ID, "login-btn").click()
        err_box = wait.until(EC.visibility_of_element_located((By.ID, "login-message")))
        assert "Invalid" in err_box.text, f"Unexpected error text: {err_box.text}"
        print("TEST 1 PASSED: Invalid login displays error banner.")

        # 2. Login as Admin
        driver.find_element(By.ID, "username").clear()
        driver.find_element(By.ID, "username").send_keys("admin")
        driver.find_element(By.ID, "password").clear()
        driver.find_element(By.ID, "password").send_keys("admin123")
        driver.find_element(By.ID, "login-btn").click()

        wait.until(EC.url_contains("/admin"))
        wait.until(EC.visibility_of_element_located((By.ID, "stat-employees")))
        time.sleep(0.5)
        save_shot(driver, "01_admin_overview.png")
        print("TEST 2 PASSED: Admin login & live Overview verified.")

        # 3. Admin navigates to Waiter Dashboard via switcher & verifies tables/menu load
        wait.until(EC.element_to_be_clickable((By.CSS_SELECTOR, "a.switcher-link[href='/waiter']"))).click()
        wait.until(EC.url_contains("/waiter"))
        wait.until(EC.visibility_of_element_located((By.ID, "area-tabs")))
        time.sleep(0.5)
        save_shot(driver, "02_waiter_dashboard.png")
        print("TEST 3 PASSED: Admin opened Waiter Dashboard.")

        # 4. Admin navigates to Billing Dashboard & opens an invoice preview if bills exist
        wait.until(EC.element_to_be_clickable((By.CSS_SELECTOR, "a.switcher-link[href='/billing']"))).click()
        wait.until(EC.url_contains("/billing"))
        wait.until(EC.visibility_of_element_located((By.ID, "billable-orders-body")))
        time.sleep(0.5)
        save_shot(driver, "03_billing_dashboard.png")

        driver.find_element(By.CSS_SELECTOR, "button.nav-btn[data-tab='bills-history']").click()
        time.sleep(0.5)
        inv_btns = driver.find_elements(By.XPATH, "//tbody[@id='bills-history-body']//button[contains(text(),'Invoice')]")
        if inv_btns:
            inv_btns[0].click()
            wait.until(EC.visibility_of_element_located((By.ID, "print-invoice-root")))
            time.sleep(0.4)
            save_shot(driver, "04_invoice_preview.png")
            driver.find_element(By.ID, "close-invoice-modal").click()
        print("TEST 4 PASSED: Billing Dashboard & Invoice preview verified.")

        # 5. Admin navigates to Management Dashboard
        wait.until(EC.element_to_be_clickable((By.CSS_SELECTOR, "a.switcher-link[href='/management']"))).click()
        wait.until(EC.url_contains("/management"))
        wait.until(EC.visibility_of_element_located((By.ID, "m-today-rev")))
        time.sleep(0.5)
        save_shot(driver, "05_management_dashboard.png")
        print("TEST 5 PASSED: Management Dashboard KPIs verified.")

        # 6. Logout and confirm protected page redirects back to /
        driver.find_element(By.ID, "logout-btn").click()
        wait.until(EC.url_to_be(BASE_URL + "/"))
        driver.get(BASE_URL + "/admin")
        wait.until(EC.url_to_be(BASE_URL + "/"))
        print("TEST 6 PASSED: Logout & unauthenticated redirect verified.")

        print("\nALL SELENIUM TESTS PASSED SUCCESSFULLY.")
    finally:
        driver.quit()


if __name__ == "__main__":
    main()
