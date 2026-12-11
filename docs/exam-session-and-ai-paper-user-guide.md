# Exam Session aur AI Question Paper — Customer Guide

Yeh guide School Examinations & Marks module mein subject-wise exam schedule banane, AI se question paper taiyar karne, approval lene aur print karne ke liye hai.

> **Exam session ka matlab:** Is workflow mein ek class, academic session aur exam type ke liye har subject ka alag exam record banta hai. In subject exams ko ek saath schedule kiya ja sakta hai.

## Shuru karne se pehle

- Sahi institute aur active branch mein sign in karein.
- Exam schedule banane ke liye aise account ka use karein jiske paas exam schedule create karne ki permission ho. Bulk Exam Scheduler teachers ke liye nahi dikhaya jata.
- Target class aur uske subjects pehle se set hone chahiye. Agar section-wise exam chahiye to section bhi set hona chahiye.
- AI paper ke liye chapter ke notes/text ya PDF/book-page photos taiyar rakhein.
- Gemini connection status check karein. Agar AI key configured nahi hai, to key set karne ke liye authorised administrator ki zaroorat ho sakti hai.

## Part 1 — Exam session schedule karna

1. **Academic Operations → School Examinations & Marks** kholein.
2. **Bulk Exam Scheduler** tab par jaayein.
3. Schedule details bharein:
   - **Target Class:** jis class ke exams banane hain. Ek specific class select karein; `All Classes` schedule create karne ke liye valid selection nahi hai.
   - **Section (Optional):** kisi ek section ke liye select karein, ya `All Sections` chhodein.
   - **Academic Session** aur **Exam Type / Term:** apne school ke liye sahi options chunein.
   - **Default Max Marks** aur **Default Passing Marks:** subject-wise values alag hon to neeche har subject row mein unhe update karein.
   - **Exam Start Date** aur **Paper Spacing:** pehle exam ki date aur baaki papers ke beech ka gap chunein. Date sequence banate waqt Sundays automatically skip hote hain. Sunday warning aaye to schedule confirm karne se pehle dates check karein.
4. Class select karne ke baad **Subject Exam Papers** rows curriculum se automatically load hoti hain. Har row mein subject, paper title, exam date, maximum marks aur passing marks verify karein.
   - Curriculum subjects load na hon to **Load Curriculum** ya **Load Default Subjects** dekhein.
   - Extra paper ke liye **Add Subject** use karein.
   - **Re-Sequence (Skip Sun)** dates ko chosen spacing ke hisaab se dobara set karta hai.
5. **Schedule N Exam Papers** par click karein, confirmation details check karein aur schedule confirm karein.
6. Schedule hone ke baad exam list mein class/session/type filters laga kar naye subject exams dekhein.

## Part 2 — Exam ke liye AI paper banana

1. Exam list mein sahi subject exam card dhoondhein. Title, class/section, exam date aur marks dobara verify karein.
2. Us card par **AI Paper** click karein. Paper Studio mein exam ki details pehle se aati hain.
3. **1. Chapter & Blueprint** tab mein:
   - **Chapter / Topic Name** aur **Subject** verify karein.
   - **Paper Language / Medium** aur **Exam Duration** chunein.
   - **Paper Blueprint & Difficulty Mix** mein har section ke question count aur per-question marks set karein:
     - Section A — MCQ
     - Section B — Fill in Blanks
     - Section C — Short Answer
     - Section D — Long Answer
   - **Blueprint Total** mein questions aur marks check karein. Blueprint ke total marks ko exam ke required full marks ke saath match karein. Easy, Medium aur Hard percentages bhi apne desired mix ke mutabik set karein.
4. AI ko chapter ka source dein. Dono tareeqon mein se ek ya dono use kar sakte hain:
   - **Upload Chapter PDF / Book Page Photos:** PDF ya image upload karein. Ek baar mein adhiktam 6 files; har file 6 MB tak ho sakti hai.
   - **Copy-Paste Chapter Text / Syllabus / Key Notes:** relevant content paste karein.
5. **Generate Question Paper with Agentic AI** click karein. Generation ke dauran dialog band na karein. Paper taiyar hone par Studio **2. Review, Edit & Approval** tab khol deta hai.

### Gemini key configured nahi hai?

Studio mein **Setup Gemini Key** option sirf authorised users ko dikh sakta hai. Apne institute ke authorised administrator se Gemini connection configure karne ko kahein. Key set hone ke baad dobara generation karein.

Gemini key ki zaroorat ho to authorised administrator [Google AI Studio](https://aistudio.google.com/apikey) se key le sakta hai. Key ko sirf IMSERP ke **Setup Gemini Key** panel mein enter karein.

## Part 3 — Review, edits aur approval

1. Har question ka text, section/type, options, correct answer, marks aur marking scheme dhyan se check karein. AI-generated content ko subject teacher se verify karwana chahiye.
2. Zaroorat par:
   - **Edit** se question ya answer details sudharein.
   - **Regenerate** se kisi question ka naya version banayein.
   - **Add Question** ya delete action se question count badlein/ghatayein.
   - General Instructions ko update karein.
3. Changes ke baad **Save Edits** click karein.
4. Paper ko approval ke liye bhejne ke liye **Submit for Approval** click karein.
5. Jis user ke paas approval/edit permission hai, woh paper review karke:
   - **Approve & Lock** kare — paper official printing ke liye lock ho jayega; ya
   - **Request Revision** kare — creator zaroori sudhar karke dobara submit kar sakta hai.
6. Locked paper ko badalne ke liye authorised user **Unlock Paper** kare. Changes save karne ke baad paper ko phir se review/approval ke liye bhejein.

## Part 4 — Paper aur answer key print karna

1. **3. Print Paper (Set A/B/C) & Answer Key** tab kholein.
2. **Set A**, **Set B** ya **Set C** chunein. Set B aur C questions ka shuffled order use karte hain.
3. Preview mein institute/branch details, subject, class, chapter, duration, full marks, student details aur har question check karein.
4. Students ke liye **Print Question Paper (Set X)** click karein.
5. Staff copy ke liye sahi set select karke **Print Answer Key & Rubric** click karein. Answer key students ke paper ke saath distribute na karein.
6. Browser print preview mein paper size **A4** aur orientation **Portrait** check karein. Page break, question cut-off aur total marks verify karne ke baad print karein.

## Agar koi step kaam na kare

| Samasya | Kya check karein |
| --- | --- |
| Bulk Exam Scheduler nahi dikh raha | Is tab ke liye exam scheduling permission chahiye; yeh teacher view mein nahi hota. |
| Class select karne ke baad subjects nahi aaye | Class ka curriculum/subject mapping check karein; zaroorat par Load Default Subjects ya Add Subject use karein. |
| AI generation start nahi hoti | Chapter text paste karein ya supported PDF/image upload karein, aur Blueprint mein kam-se-kam ek question rakhein. |
| Gemini/API key ka message aata hai | Authorised administrator se Gemini key configure karwa kar dobara try karein. |
| Schedule confirm nahi hota | Required fields, subject rows, dates, marks aur ek specific Target Class check karein. |
| Print window nahi khulti | Browser mein is site ke pop-ups allow karein, phir print action dobara karein. |

