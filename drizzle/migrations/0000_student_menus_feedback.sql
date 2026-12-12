CREATE TABLE public.weekly_menus (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  canteen_name text NOT NULL,
  week_start date NOT NULL,
  raw_text text NOT NULL DEFAULT '',
  items jsonb NOT NULL DEFAULT '[]'::jsonb,
  is_sample boolean NOT NULL DEFAULT false,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX weekly_menus_week_idx ON public.weekly_menus (week_start DESC, created_at DESC);
GRANT ALL ON public.weekly_menus TO service_role;
ALTER TABLE public.weekly_menus ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.menu_feedback (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  menu_id uuid NOT NULL REFERENCES public.weekly_menus(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  liked text[] NOT NULL DEFAULT '{}',
  disliked text[] NOT NULL DEFAULT '{}',
  wish text NOT NULL DEFAULT '',
  restrictions text[] NOT NULL DEFAULT '{}',
  hygiene smallint NOT NULL CHECK (hygiene BETWEEN 1 AND 5),
  environment smallint NOT NULL CHECK (environment BETWEEN 1 AND 5),
  variety smallint NOT NULL CHECK (variety BETWEEN 1 AND 5),
  price smallint NOT NULL CHECK (price BETWEEN 1 AND 5),
  speed smallint NOT NULL CHECK (speed BETWEEN 1 AND 5),
  freshness smallint NOT NULL CHECK (freshness BETWEEN 1 AND 5),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (menu_id, user_id)
);
GRANT ALL ON public.menu_feedback TO service_role;
ALTER TABLE public.menu_feedback ENABLE ROW LEVEL SECURITY;

INSERT INTO public.weekly_menus (id, canteen_name, week_start, raw_text, is_sample, items) VALUES
('00000000-0000-4000-8000-00000000a001', '示例小学食堂', '2026-12-14', '示例菜单（非平台数据）', true, '[
{"day":1,"meal":"lunch","name":"米饭","groups":["staple"],"cooking":"steamed","processed":false,"sugary":false,"spicy":false,"cilantro":false,"allergens":[]},
{"day":1,"meal":"lunch","name":"红烧鸡腿","groups":["protein"],"cooking":"braised","processed":false,"sugary":false,"spicy":false,"cilantro":false,"allergens":[]},
{"day":1,"meal":"lunch","name":"番茄炒蛋","groups":["protein","vegetable"],"cooking":"stir_fried","processed":false,"sugary":false,"spicy":false,"cilantro":false,"allergens":["egg"]},
{"day":1,"meal":"lunch","name":"清炒小白菜","groups":["vegetable"],"cooking":"stir_fried","processed":false,"sugary":false,"spicy":false,"cilantro":false,"allergens":[]},
{"day":1,"meal":"lunch","name":"紫菜蛋花汤","groups":["vegetable"],"cooking":"boiled","processed":false,"sugary":false,"spicy":false,"cilantro":false,"allergens":["egg"]},
{"day":2,"meal":"lunch","name":"米饭","groups":["staple"],"cooking":"steamed","processed":false,"sugary":false,"spicy":false,"cilantro":false,"allergens":[]},
{"day":2,"meal":"lunch","name":"炸鸡排","groups":["protein"],"cooking":"fried","processed":false,"sugary":false,"spicy":false,"cilantro":false,"allergens":[]},
{"day":2,"meal":"lunch","name":"火腿肠炒黄瓜","groups":["protein","vegetable"],"cooking":"stir_fried","processed":true,"sugary":false,"spicy":false,"cilantro":false,"allergens":[]},
{"day":2,"meal":"lunch","name":"麻婆豆腐","groups":["dairy_soy"],"cooking":"braised","processed":false,"sugary":false,"spicy":true,"cilantro":false,"allergens":[]},
{"day":2,"meal":"lunch","name":"冬瓜汤","groups":["vegetable"],"cooking":"boiled","processed":false,"sugary":false,"spicy":false,"cilantro":false,"allergens":[]},
{"day":3,"meal":"lunch","name":"蛋炒饭","groups":["staple"],"cooking":"stir_fried","processed":false,"sugary":false,"spicy":false,"cilantro":false,"allergens":["egg"]},
{"day":3,"meal":"lunch","name":"炸鱼柳","groups":["protein"],"cooking":"fried","processed":false,"sugary":false,"spicy":false,"cilantro":false,"allergens":["seafood"]},
{"day":3,"meal":"lunch","name":"培根炒包菜","groups":["protein","vegetable"],"cooking":"stir_fried","processed":true,"sugary":false,"spicy":false,"cilantro":false,"allergens":[]},
{"day":3,"meal":"lunch","name":"香菜拌豆皮","groups":["dairy_soy"],"cooking":"cold","processed":false,"sugary":false,"spicy":false,"cilantro":true,"allergens":[]},
{"day":3,"meal":"lunch","name":"酸奶","groups":["dairy_soy"],"cooking":"other","processed":false,"sugary":true,"spicy":false,"cilantro":false,"allergens":["milk"]},
{"day":4,"meal":"lunch","name":"米饭","groups":["staple"],"cooking":"steamed","processed":false,"sugary":false,"spicy":false,"cilantro":false,"allergens":[]},
{"day":4,"meal":"lunch","name":"土豆烧牛肉","groups":["protein"],"cooking":"braised","processed":false,"sugary":false,"spicy":false,"cilantro":false,"allergens":[]},
{"day":4,"meal":"lunch","name":"虾仁蒸蛋","groups":["protein"],"cooking":"steamed","processed":false,"sugary":false,"spicy":false,"cilantro":false,"allergens":["seafood","egg"]},
{"day":4,"meal":"lunch","name":"蒜蓉西兰花","groups":["vegetable"],"cooking":"stir_fried","processed":false,"sugary":false,"spicy":false,"cilantro":false,"allergens":[]},
{"day":4,"meal":"lunch","name":"苹果","groups":["fruit"],"cooking":"other","processed":false,"sugary":false,"spicy":false,"cilantro":false,"allergens":[]},
{"day":5,"meal":"lunch","name":"肉酱面","groups":["staple","protein"],"cooking":"boiled","processed":false,"sugary":false,"spicy":false,"cilantro":false,"allergens":[]},
{"day":5,"meal":"lunch","name":"宫保鸡丁","groups":["protein"],"cooking":"stir_fried","processed":false,"sugary":false,"spicy":true,"cilantro":false,"allergens":["nuts"]},
{"day":5,"meal":"lunch","name":"清炒菠菜","groups":["vegetable"],"cooking":"stir_fried","processed":false,"sugary":false,"spicy":false,"cilantro":false,"allergens":[]},
{"day":5,"meal":"lunch","name":"玉米排骨汤","groups":["protein","vegetable"],"cooking":"boiled","processed":false,"sugary":false,"spicy":false,"cilantro":false,"allergens":[]},
{"day":5,"meal":"lunch","name":"香蕉","groups":["fruit"],"cooking":"other","processed":false,"sugary":false,"spicy":false,"cilantro":false,"allergens":[]}
]'::jsonb);